import 'dotenv/config';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';

const require = createRequire(import.meta.url);
const { NestFactory } = require('@nestjs/core');
const { DataSource } = require('typeorm');
const { AppModule } = require('../dist/app.module');
const { configureApp } = require('../dist/setup');

const stamp = Date.now();
const password = 'Pass-1234';
const newPassword = 'Pass-5678';

const tempNames = [
  `TempCase_${stamp}`,
  `TempOther_${stamp}`,
  `tempother_${stamp}`,
  `temp_admin1_${stamp}`,
  `temp_admin2_${stamp}`,
  `temp_reader_${stamp}`,
  `temp_activity_a_${stamp}`,
  `temp_activity_b_${stamp}`,
];
const createdDocIds = [];

let app, base, db;

async function call(method, path, { token, body, form } = {}) {
  const r = await fetch(base + path, {
    method,
    headers: {
      ...(token && { Authorization: `Bearer ${token}` }),
      ...(body && { 'Content-Type': 'application/json' }),
    },
    body: form ?? (body && JSON.stringify(body)),
  });
  return { status: r.status, body: await r.json() };
}

before(async () => {
  app = await NestFactory.create(AppModule, { logger: false });
  configureApp(app);
  await app.listen(0, '127.0.0.1');
  base = `http://127.0.0.1:${app.getHttpServer().address().port}/api`;
  db = app.get(DataSource);
});

after(async () => {
  if (createdDocIds.length) {
    await db.query('DELETE FROM documents WHERE id = ANY($1)', [createdDocIds]);
  }
  await db.query('DELETE FROM audit_logs WHERE LOWER(actor_username) = ANY($1)', [
    tempNames.map((n) => n.toLowerCase()),
  ]);
  await db.query('DELETE FROM users WHERE LOWER(username) = ANY($1)', [
    tempNames.map((n) => n.toLowerCase()),
  ]);
  await app.close();
});

test('enforces case-insensitive username uniqueness on signup and username change', async () => {
  const first = await call('POST', '/auth/signup', { body: { username: tempNames[0], password } });
  assert.equal(first.status, 201);

  const dupDifferentCase = await call('POST', '/auth/signup', {
    body: { username: tempNames[0].toLowerCase(), password },
  });
  assert.equal(dupDifferentCase.status, 400);
  assert.equal(dupDifferentCase.body.detail, 'Username already taken');

  const second = await call('POST', '/auth/signup', { body: { username: tempNames[1], password } });
  assert.equal(second.status, 201);

  const conflictRename = await call('PATCH', '/auth/username', {
    token: second.body.access_token,
    body: { username: tempNames[0].toUpperCase() },
  });
  assert.equal(conflictRename.status, 400);
  assert.equal(conflictRename.body.detail, 'Username already taken');

  // Changing own username casing is allowed
  const ownCaseRename = await call('PATCH', '/auth/username', {
    token: second.body.access_token,
    body: { username: tempNames[2] },
  });
  assert.equal(ownCaseRename.status, 200);
  assert.equal(ownCaseRename.body.username, tempNames[2]);
});

test('wrong current password returns 400 without invalidating session, and password change rotates tokenVersion', async () => {
  const userRes = await call('POST', '/auth/signup', { body: { username: tempNames[5], password } });
  assert.equal(userRes.status, 201);
  const oldToken = userRes.body.access_token;

  const wrongChange = await call('PATCH', '/auth/password', {
    token: oldToken,
    body: {
      current_password: 'WrongPassword1',
      new_password: newPassword,
      confirm_password: newPassword,
    },
  });
  assert.equal(wrongChange.status, 400);
  assert.equal((await call('GET', '/auth/me', { token: oldToken })).status, 200);

  const wrongDelete = await call('DELETE', '/auth/account', {
    token: oldToken,
    body: { password: 'WrongPassword1', confirmation: 'DELETE' },
  });
  assert.equal(wrongDelete.status, 400);
  assert.equal((await call('GET', '/auth/me', { token: oldToken })).status, 200);

  const changed = await call('PATCH', '/auth/password', {
    token: oldToken,
    body: {
      current_password: password,
      new_password: newPassword,
      confirm_password: newPassword,
    },
  });
  assert.equal(changed.status, 200);
  assert.ok(changed.body.access_token);

  // Old token is invalidated, new token works
  assert.equal((await call('GET', '/auth/me', { token: oldToken })).status, 401);
  assert.equal((await call('GET', '/auth/me', { token: changed.body.access_token })).status, 200);
});

test('shared documents survive admin account deletion and audit logs keep deleted username', async () => {
  const admin1Res = await call('POST', '/auth/signup', { body: { username: tempNames[3], password } });
  const admin2Res = await call('POST', '/auth/signup', { body: { username: tempNames[4], password } });
  assert.equal(admin1Res.status, 201);
  assert.equal(admin2Res.status, 201);

  await db.query(`UPDATE users SET role = 'admin' WHERE username = ANY($1)`, [[tempNames[3], tempNames[4]]]);

  const admin1Token = admin1Res.body.access_token;
  const admin2Token = admin2Res.body.access_token;

  // Upload a shared document and a private document as admin1
  const sharedForm = new FormData();
  sharedForm.append('shared', 'true');
  sharedForm.append('file', new Blob(['Shared survival guide content for deletion test']), 'surviving-shared.txt');
  const sharedUpload = await call('POST', '/documents', { token: admin1Token, form: sharedForm });
  assert.equal(sharedUpload.status, 201);
  const sharedDocId = sharedUpload.body.id;
  createdDocIds.push(sharedDocId);

  const privateForm = new FormData();
  privateForm.append('file', new Blob(['Private note content for deletion test']), 'private-deleted.txt');
  const privateUpload = await call('POST', '/documents', { token: admin1Token, form: privateForm });
  assert.equal(privateUpload.status, 201);
  const privateDocId = privateUpload.body.id;
  createdDocIds.push(privateDocId);

  // Delete admin1's account
  const del = await call('DELETE', '/auth/account', {
    token: admin1Token,
    body: { password, confirmation: 'DELETE' },
  });
  assert.equal(del.status, 200);
  assert.deepEqual(del.body, { ok: true });

  // Private document is deleted, shared document survives with user_id = NULL
  const [privateRow] = await db.query('SELECT id FROM documents WHERE id = $1', [privateDocId]);
  assert.equal(privateRow, undefined);

  const [sharedRow] = await db.query('SELECT id, user_id, is_shared FROM documents WHERE id = $1', [sharedDocId]);
  assert.ok(sharedRow);
  assert.equal(sharedRow.user_id, null);
  assert.equal(sharedRow.is_shared, true);

  // Another user can still list and read the shared document
  const listRes = await call('GET', '/documents', { token: admin2Token });
  assert.equal(listRes.status, 200);
  assert.ok(listRes.body.some((d) => d.id === sharedDocId));

  const detailRes = await call('GET', `/documents/${sharedDocId}`, { token: admin2Token });
  assert.equal(detailRes.status, 200);
  assert.equal(detailRes.body.filename, 'surviving-shared.txt');

  // Audit logs still show admin1's username after account deletion
  const logsRes = await call('GET', '/admin/audit-logs?limit=50', { token: admin2Token });
  assert.equal(logsRes.status, 200);
  const admin1Logs = logsRes.body.items.filter((e) => e.actor === tempNames[3]);
  assert.ok(admin1Logs.some((e) => e.action === 'create' && e.entity_type === 'document' && e.entity_id === sharedDocId));
  assert.ok(admin1Logs.some((e) => e.action === 'delete' && e.entity_type === 'user'));

  const dbLogs = await db.query(
    'SELECT actor_id, actor_username FROM audit_logs WHERE actor_username = $1',
    [tempNames[3]],
  );
  assert.ok(dbLogs.length >= 2);
  assert.ok(dbLogs.every((row) => row.actor_id === null && row.actor_username === tempNames[3]));
});

test('GET /auth/activity returns only the logged-in user stats, 7-day chart, and recent activity', async () => {
  assert.equal((await call('GET', '/auth/activity')).status, 401);

  const userARes = await call('POST', '/auth/signup', { body: { username: tempNames[6], password } });
  const userBRes = await call('POST', '/auth/signup', { body: { username: tempNames[7], password } });
  assert.equal(userARes.status, 201);
  assert.equal(userBRes.status, 201);
  const tokenA = userARes.body.access_token;
  const tokenB = userBRes.body.access_token;

  // User A uploads 1 doc and creates 1 chat; User B uploads 1 doc and creates 1 chat
  const formA = new FormData();
  formA.append('file', new Blob(['User A notes for profile activity']), 'user-a-notes.txt');
  const docA = await call('POST', '/documents', { token: tokenA, form: formA });
  assert.equal(docA.status, 201);
  createdDocIds.push(docA.body.id);

  const chatA = await call('POST', '/conversations/', { token: tokenA });
  assert.equal(chatA.status, 201);

  const formB = new FormData();
  formB.append('file', new Blob(['User B private notes']), 'user-b-notes.txt');
  const docB = await call('POST', '/documents', { token: tokenB, form: formB });
  assert.equal(docB.status, 201);
  createdDocIds.push(docB.body.id);

  const chatB = await call('POST', '/conversations/', { token: tokenB });
  assert.equal(chatB.status, 201);

  const actA = await call('GET', '/auth/activity', { token: tokenA });
  assert.equal(actA.status, 200);
  assert.equal(actA.body.stats.documents, 1);
  assert.equal(actA.body.stats.chats, 1);
  assert.equal(actA.body.stats.messages, 0);
  assert.equal(actA.body.daily.length, 7);
  assert.equal(actA.body.daily.at(-1).documents, 1);
  assert.ok(actA.body.recent.some((r) => r.title === 'user-a-notes.txt'));
  assert.ok(!actA.body.recent.some((r) => r.title === 'user-b-notes.txt'));
});

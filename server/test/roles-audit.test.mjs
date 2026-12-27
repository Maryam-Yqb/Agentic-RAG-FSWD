// Covers the three required audit tests: authorized change, unauthorized
// change and admin review.
import 'dotenv/config';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';

const require = createRequire(import.meta.url);
const { NestFactory } = require('@nestjs/core');
const { createCanvas } = require('@napi-rs/canvas');
const { DataSource } = require('typeorm');
const { AppModule } = require('../dist/app.module');
const { configureApp } = require('../dist/setup');

const stamp = Date.now();
const names = [`audit_admin_${stamp}`, `audit_owner_${stamp}`, `audit_other_${stamp}`];
const password = 'pass-1234';
let app, base, db, admin, owner, other;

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

function imageForm() {
  const canvas = createCanvas(900, 200);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, 900, 200);
  ctx.fillStyle = '#000';
  ctx.font = '56px sans-serif';
  ctx.fillText('Enzymes lower activation energy', 30, 120);
  const form = new FormData();
  form.append('file', new Blob([canvas.toBuffer('image/png')]), 'enzymes.png');
  return form;
}

const entries = (documentId) =>
  db.query(
    `SELECT actor_username, action, details, created_at FROM audit_logs
     WHERE entity_type = 'document' AND entity_id = $1 ORDER BY id`,
    [documentId],
  );

before(async () => {
  app = await NestFactory.create(AppModule, { logger: false });
  configureApp(app);
  await app.listen(0, '127.0.0.1');
  base = `http://127.0.0.1:${app.getHttpServer().address().port}/api`;
  db = app.get(DataSource);
  [admin, owner, other] = await Promise.all(
    names.map(async (username) => (await call('POST', '/auth/signup', { body: { username, password } })).body),
  );
  await db.query(`UPDATE users SET role = 'admin' WHERE username = $1`, [names[0]]);
  [admin, owner, other] = [admin, owner, other].map((u) => u.access_token);
});

after(async () => {
  await db.query('DELETE FROM audit_logs WHERE actor_username = ANY($1)', [names]);
  await db.query('DELETE FROM users WHERE username = ANY($1)', [names]);
  await app.close();
});

test('signup cannot choose a role', async () => {
  const username = `audit_sneaky_${stamp}`;
  names.push(username);
  const r = await call('POST', '/auth/signup', { body: { username, password, role: 'admin' } });
  assert.equal(r.body.role, 'user');
});

test('records authorized changes and nothing for unauthorized ones', async () => {
  const doc = (await call('POST', '/documents', { token: owner, form: imageForm() })).body;
  const renamed = await call('PATCH', `/documents/${doc.id}`, { token: owner, body: { filename: 'biology.png' } });
  assert.equal(renamed.body.filename, 'biology.png');

  for (const [method, body] of [['PATCH', { filename: 'hacked.png' }], ['DELETE']]) {
    assert.equal((await call(method, `/documents/${doc.id}`, { token: other, body })).status, 403);
    assert.equal((await call(method, `/documents/${doc.id}`, { body })).status, 401);
  }
  assert.equal((await call('PATCH', `/documents/${doc.id}`, { token: owner, body: { filename: '  ' } })).status, 400);
  assert.equal((await call('GET', `/documents/${doc.id}`, { token: owner })).body.filename, 'biology.png');

  assert.equal((await call('DELETE', `/documents/${doc.id}`, { token: owner })).status, 200);
  const log = await entries(doc.id);
  assert.deepEqual(log.map((e) => e.action), ['create', 'update', 'delete']);
  assert.ok(log.every((e) => e.actor_username === names[1] && e.created_at));
  assert.equal(log[1].details, 'enzymes.png -> biology.png');
});

test('only an admin can review the log and manage roles', async () => {
  for (const path of ['/admin/audit-logs', '/admin/users']) {
    assert.equal((await call('GET', path)).status, 401);
    assert.equal((await call('GET', path, { token: owner })).status, 403);
  }
  const log = await call('GET', '/admin/audit-logs?limit=100', { token: admin });
  assert.equal(log.status, 200);
  assert.ok(log.body.items.some((e) => e.actor === names[1]));
  assert.doesNotMatch(JSON.stringify(log.body), /pass-1234|eyJ|\$2[aby]\$/);

  const users = (await call('GET', '/admin/users', { token: admin })).body;
  assert.ok(users.every((u) => !('hashedPassword' in u) && !('hashed_password' in u)));
  const idOf = (name) => users.find((u) => u.username === name).id;

  const self = await call('PATCH', `/admin/users/${idOf(names[0])}/role`, { token: admin, body: { role: 'user' } });
  assert.equal(self.status, 400);
  const promote = await call('PATCH', `/admin/users/${idOf(names[2])}/role`, { token: admin, body: { role: 'admin' } });
  assert.equal(promote.body.role, 'admin');
  // takes effect on the token the user already has
  assert.equal((await call('GET', '/admin/users', { token: other })).status, 200);
});

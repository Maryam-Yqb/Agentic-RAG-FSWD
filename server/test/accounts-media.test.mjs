import 'dotenv/config';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
process.env.RATE_LIMIT_EMAIL = '0';
process.env.RATE_LIMIT_FORGOT = '0';
const { NestFactory } = require('@nestjs/core');
const { DataSource } = require('typeorm');
const { AppModule } = require('../dist/app.module');
const { configureApp } = require('../dist/setup');
const { LlmService } = require('../dist/chat/llm.service');
const { MailService } = require('../dist/auth/mail.service');
const { GoogleService } = require('../dist/auth/google.service');

const stamp = Date.now();
const username = `acct_${stamp}`;
const googleName = `goog${stamp}`;
const email = `${username}@example.com`;
const sent = [];
let app, base, db, token, docId, adminToken;

async function call(method, path, { token, body, form } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body) headers['Content-Type'] = 'application/json';
  const r = await fetch(`${base}${path}`, { method, headers, body: form ?? (body && JSON.stringify(body)) });
  const text = await r.text();
  return { status: r.status, body: r.headers.get('content-type')?.includes('json') ? JSON.parse(text) : text };
}
const linkToken = () => new URL(sent.at(-1).text.match(/http\S+/)[0]).searchParams.get('token');

before(async () => {
  app = await NestFactory.create(AppModule, { logger: false });
  configureApp(app);
  const mail = app.get(MailService);
  Object.defineProperty(mail, 'enabled', { get: () => true });
  mail.send = async (to, subject, text) => sent.push({ to, subject, text });
  process.env.APP_URL = 'http://app.test';
  const google = app.get(GoogleService);
  Object.defineProperty(google, 'clientId', { get: () => 'test-client' });
  google.verify = async (credential) => JSON.parse(credential);
  app.get(LlmService).complete = async (prompt) =>
    prompt.includes('mind map')
      ? JSON.stringify({ label: 'Cells', children: [{ label: 'Mitochondria', children: [{ label: 'ATP' }] }, { label: '' }] })
      : 'Cells have mitochondria.';
  await app.listen(0, '127.0.0.1');
  base = `http://127.0.0.1:${app.getHttpServer().address().port}/api`;
  db = app.get(DataSource);
  token = (await call('POST', '/auth/signup', { body: { username, password: 'Passw0rd1' } })).body.access_token;
});

after(async () => {
  if (docId) await db.query('DELETE FROM documents WHERE id = $1', [docId]);
  await db.query('DELETE FROM users WHERE username = $1 OR username LIKE $2', [username, `${googleName}%`]);
  await db.query('DELETE FROM audit_logs WHERE actor_username = $1 OR actor_username LIKE $2', [username, `${googleName}%`]);
  await app.close();
});

test('an email is confirmed by a single-use link, and needs the password to set', async () => {
  assert.equal((await call('PUT', '/auth/email', { token, body: { email, password: 'wrong' } })).status, 400);
  const set = await call('PUT', '/auth/email', { token, body: { email: email.toUpperCase(), password: 'Passw0rd1' } });
  assert.equal(set.body.email, email);
  assert.equal(set.body.email_verified, false);

  // nothing is sent for an address that is not confirmed yet
  const before = sent.length;
  assert.equal((await call('POST', '/auth/password/forgot', { body: { email } })).status, 200);
  assert.equal(sent.length, before);

  const link = linkToken();
  assert.equal((await call('POST', '/auth/email/verify', { body: { token: link } })).status, 200);
  assert.equal((await call('POST', '/auth/email/verify', { body: { token: link } })).status, 400);
  assert.equal((await call('GET', '/auth/me', { token })).body.email_verified, true);
});

test('a reset link changes the password once and signs other sessions out', async () => {
  const unknown = await call('POST', '/auth/password/forgot', { body: { email: 'nobody@example.com' } });
  const known = await call('POST', '/auth/password/forgot', { body: { email } });
  assert.deepEqual(known.body, unknown.body);
  await new Promise((resolve) => setTimeout(resolve, 200));
  assert.equal(sent.at(-1).subject, 'Reset your password');

  const link = linkToken();
  const reset = await call('POST', '/auth/password/reset', { body: { token: link, password: 'Changed123' } });
  assert.equal(reset.status, 200);
  assert.equal((await call('POST', '/auth/password/reset', { body: { token: link, password: 'Again1234' } })).status, 400);
  assert.equal((await call('GET', '/auth/me', { token })).status, 401);
  const login = await call('POST', '/auth/login', { body: { username, password: 'Changed123' } });
  assert.equal(login.status, 200);
  token = login.body.access_token;
});

test('Google sign-in links a confirmed email and otherwise makes a new account', async () => {
  const linked = await call('POST', '/auth/google', { body: { credential: JSON.stringify({ id: `a${stamp}`, email }) } });
  assert.equal(linked.body.username, username);

  const credential = JSON.stringify({ id: `b${stamp}`, email: `${googleName}@example.com` });
  const fresh = await call('POST', '/auth/google', { body: { credential } });
  assert.equal(fresh.body.username, googleName);
  assert.equal((await call('POST', '/auth/google', { body: { credential } })).body.username, googleName);

  const own = fresh.body.access_token;
  assert.equal((await call('GET', '/auth/me', { token: own })).body.has_password, false);
  const gone = await call('DELETE', '/auth/account', { token: own, body: { confirmation: 'DELETE' } });
  assert.equal(gone.status, 200);
});

test('mind map and audio overview are made from a readable document', async () => {
  const form = new FormData();
  form.append('file', new Blob(['Cells contain mitochondria, which make ATP.']), 'mindmap.txt');
  docId = (await call('POST', '/documents', { token, form })).body.id;

  const map = await call('POST', `/study/documents/${docId}/mindmap`, { token });
  assert.equal(map.status, 201);
  assert.deepEqual(map.body.tree.children, [{ label: 'Mitochondria', children: [{ label: 'ATP', children: [] }] }]);
  const audio = await call('POST', `/study/documents/${docId}/audio`, { token });
  assert.equal(audio.body.script, 'Cells have mitochondria.');
});

test('usage analytics is for admins only and has one row per day', async () => {
  assert.equal((await call('GET', '/admin/analytics', { token })).status, 403);
  await db.query(`UPDATE users SET role = 'admin' WHERE username = $1`, [username]);
  const res = await call('GET', '/admin/analytics?days=7', { token });
  await db.query(`UPDATE users SET role = 'user' WHERE username = $1`, [username]);
  assert.equal(res.body.daily.length, 7);
  assert.ok(res.body.daily.at(-1).signups >= 1);
  assert.ok('quizzes' in res.body.features);
});

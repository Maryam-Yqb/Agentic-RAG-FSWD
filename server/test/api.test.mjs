import 'dotenv/config';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';

const require = createRequire(import.meta.url);
const { NestFactory } = require('@nestjs/core');
const { AppModule } = require('../dist/app.module');
const { configureApp } = require('../dist/setup');
const { DataSource } = require('typeorm');

const names = [`test_a_${Date.now()}`, `test_b_${Date.now()}`];
const password = 'pass-1234';
let app, base;

async function call(method, path, { token, body } = {}) {
  const r = await fetch(base + path, {
    method,
    headers: {
      ...(token && { Authorization: `Bearer ${token}` }),
      ...(body && { 'Content-Type': 'application/json' }),
    },
    body: body && JSON.stringify(body),
  });
  return { status: r.status, body: await r.json() };
}

before(async () => {
  app = await NestFactory.create(AppModule, { logger: ['error'] });
  configureApp(app);
  await app.listen(0, '127.0.0.1');
  base = `http://127.0.0.1:${app.getHttpServer().address().port}/api`;
});

after(async () => {
  await app.get(DataSource).query('DELETE FROM audit_logs WHERE actor_username = ANY($1)', [names]);
  await app.get(DataSource).query('DELETE FROM documents WHERE user_id IN (SELECT id FROM users WHERE username = ANY($1))', [names]);
  await app.get(DataSource).query('DELETE FROM users WHERE username = ANY($1)', [names]);
  await app.close();
});

test('signs up, logs in, rejects duplicates and bad passwords', async () => {
  const account = { username: names[0], password };
  assert.equal((await call('POST', '/auth/signup', { body: account })).status, 201);
  const login = await call('POST', '/auth/login', { body: account });
  assert.equal(login.status, 200);
  assert.equal(login.body.token_type, 'bearer');
  assert.equal(login.body.username, names[0]);

  const duplicate = await call('POST', '/auth/signup', { body: account });
  assert.equal(duplicate.status, 400);
  assert.equal(duplicate.body.detail, 'Username already taken');
  const wrong = await call('POST', '/auth/login', { body: { username: names[0], password: 'wrong' } });
  assert.equal(wrong.status, 401);
  assert.equal((await call('GET', '/conversations/')).status, 401);
});

test("keeps each user's chats private", async () => {
  const owner = (await call('POST', '/auth/login', { body: { username: names[0], password } })).body.access_token;
  const other = (await call('POST', '/auth/signup', { body: { username: names[1], password } })).body.access_token;

  const chat = (await call('POST', '/conversations/', { token: owner })).body;
  assert.equal(chat.title, 'New Chat');

  assert.deepEqual((await call('GET', '/conversations/', { token: other })).body, []);
  assert.equal((await call('GET', `/conversations/${chat.id}/messages`, { token: other })).status, 403);
  assert.equal((await call('DELETE', `/conversations/${chat.id}`, { token: other })).status, 403);

  assert.equal((await call('GET', `/conversations/${chat.id}/messages`, { token: owner })).status, 200);
  assert.equal((await call('DELETE', `/conversations/${chat.id}`, { token: owner })).status, 200);
});

test('enforces the signup rules and returns the profile', async () => {
  for (const [username, password, message] of [
    ['ab', 'pass-1234', /Username/],
    ['has space', 'pass-1234', /Username/],
    ['valid_name', 'short1', /at least 8/],
    ['valid_name', 'onlyletters', /letter and a number/],
  ]) {
    const r = await call('POST', '/auth/signup', { body: { username, password } });
    assert.equal(r.status, 400, `${username} / ${password}`);
    assert.match(r.body.detail, message);
  }

  const { body } = await call('POST', '/auth/login', { body: { username: names[0], password } });
  const me = await call('GET', '/auth/me', { token: body.access_token });
  assert.equal(me.body.username, names[0]);
  assert.equal(me.body.role, 'user');
  assert.ok(me.body.created_at);
  assert.ok(!('hashedPassword' in me.body));
});

test('pins and unpins conversations and sorts pinned chats first', async () => {
  const token = (await call('POST', '/auth/login', { body: { username: names[0], password } })).body.access_token;
  const older = (await call('POST', '/conversations/', { token })).body;
  const newer = (await call('POST', '/conversations/', { token })).body;
  assert.equal(older.pinned, false);

  const pinned = await call('PATCH', `/conversations/${older.id}`, { token, body: { pinned: true } });
  assert.equal(pinned.status, 200);
  assert.equal(pinned.body.pinned, true);

  const list = (await call('GET', '/conversations/', { token })).body;
  assert.equal(list[0].id, older.id);
  assert.equal(list[1].id, newer.id);

  const unpinned = await call('PATCH', `/conversations/${older.id}`, { token, body: { pinned: false } });
  assert.equal(unpinned.status, 200);
  assert.equal(unpinned.body.pinned, false);

  const listAfter = (await call('GET', '/conversations/', { token })).body;
  assert.equal(listAfter[0].id, newer.id);

  assert.equal((await call('DELETE', `/conversations/${older.id}`, { token })).status, 200);
  assert.equal((await call('DELETE', `/conversations/${newer.id}`, { token })).status, 200);
});

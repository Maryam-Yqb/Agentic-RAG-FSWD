import 'dotenv/config';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';

const require = createRequire(import.meta.url);
const { NestFactory } = require('@nestjs/core');
const { AppModule } = require('../dist/app.module');
const { configureApp } = require('../dist/setup');
const { PrismaService } = require('../dist/prisma/prisma.service');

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
  await app.get(PrismaService).user.deleteMany({ where: { username: { in: names } } });
  await app.close();
});

test('signs up, logs in, rejects duplicates and bad passwords', async () => {
  const account = { username: names[0], password };
  assert.equal((await call('POST', '/auth/signup', { body: account })).status, 200);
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
  assert.equal((await call('GET', `/conversations/${chat.id}/messages`, { token: other })).status, 404);
  assert.equal((await call('DELETE', `/conversations/${chat.id}`, { token: other })).status, 404);

  assert.equal((await call('GET', `/conversations/${chat.id}/messages`, { token: owner })).status, 200);
  assert.equal((await call('DELETE', `/conversations/${chat.id}`, { token: owner })).status, 200);
});

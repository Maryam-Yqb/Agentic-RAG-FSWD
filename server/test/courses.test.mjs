import 'dotenv/config';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';

const require = createRequire(import.meta.url);
const { NestFactory } = require('@nestjs/core');
const { DataSource } = require('typeorm');
const { AppModule } = require('../dist/app.module');
const { configureApp } = require('../dist/setup');
const { LlmService } = require('../dist/chat/llm.service');

const stamp = Date.now();
const names = [`course_a_${stamp}`, `course_b_${stamp}`];
const password = 'Pass-1234';

let app, base, db, tokenA, tokenB, docA, docB, courseId;
let lastGrounding = '';

async function call(method, path, { token, body, form } = {}) {
  const r = await fetch(base + path, {
    method,
    headers: {
      ...(token && { Authorization: `Bearer ${token}` }),
      ...(body && { 'Content-Type': 'application/json' }),
    },
    body: form ?? (body && JSON.stringify(body)),
  });
  const text = await r.text();
  const json = r.headers.get('content-type')?.includes('json');
  return { status: r.status, headers: r.headers, body: json ? JSON.parse(text) : text };
}

async function upload(token, name, content) {
  const form = new FormData();
  form.append('file', new Blob([content]), name);
  const r = await call('POST', '/documents', { token, form });
  assert.equal(r.status, 201);
  return r.body.id;
}

before(async () => {
  app = await NestFactory.create(AppModule, { logger: false });
  configureApp(app);
  const llm = app.get(LlmService);
  // records which passages reached the grader, to see what a chat searched
  llm.complete = async (prompt, options) => {
    if (prompt.includes('"sufficient"')) {
      lastGrounding = prompt;
      return JSON.stringify({ sufficient: true });
    }
    return options?.json ? JSON.stringify({ requires_rag: true }) : '';
  };
  llm.stream = async function* () {
    yield 'Answer [1].';
  };

  await app.listen(0, '127.0.0.1');
  base = `http://127.0.0.1:${app.getHttpServer().address().port}/api`;
  db = app.get(DataSource);
  [tokenA, tokenB] = await Promise.all(
    names.map(async (username) => (await call('POST', '/auth/signup', { body: { username, password } })).body.access_token),
  );
  docA = await upload(tokenA, 'cells.txt', 'Mitochondria make ATP for the cell.');
  docB = await upload(tokenA, 'rome.txt', 'Augustus was the first Roman emperor.');
});

after(async () => {
  await db.query(`DELETE FROM documents WHERE user_id IN (SELECT id FROM users WHERE username = ANY($1))`, [names]);
  await db.query(`DELETE FROM audit_logs WHERE actor_username = ANY($1)`, [names]);
  await db.query(`DELETE FROM users WHERE username = ANY($1)`, [names]);
  await app.close();
});

test('a course is created, filled and listed with counts', async () => {
  const created = await call('POST', '/courses', { token: tokenA, body: { name: ' Biology ', color: 'emerald' } });
  assert.equal(created.status, 201);
  assert.equal(created.body.name, 'Biology');
  courseId = created.body.id;

  const duplicate = await call('POST', '/courses', { token: tokenA, body: { name: 'biology' } });
  assert.equal(duplicate.status, 409);

  const filled = await call('PUT', `/courses/${courseId}/documents`, { token: tokenA, body: { document_ids: [docA] } });
  assert.equal(filled.status, 200);
  assert.deepEqual(filled.body.documents.map((d) => d.id), [docA]);
  const list = await call('GET', '/courses', { token: tokenA });
  assert.equal(list.body[0].document_count, 1);
});

test('courses and documents stay private to their owner', async () => {
  for (const [method, body] of [['GET'], ['PATCH', { name: 'Mine' }], ['DELETE']]) {
    assert.equal((await call(method, `/courses/${courseId}`, { token: tokenB, body })).status, 404);
  }
  const theirs = await call('POST', '/courses', { token: tokenB, body: { name: 'Biology' } });
  assert.equal(theirs.status, 201);
  const steal = await call('PUT', `/courses/${theirs.body.id}/documents`, { token: tokenB, body: { document_ids: [docA] } });
  assert.equal(steal.status, 400);
  assert.equal((await call('POST', '/conversations', { token: tokenB, body: { course_id: courseId } })).status, 404);
});

test('a chat in a course searches only that course', async () => {
  const sent = await call('POST', '/chat/stream', {
    token: tokenA,
    body: { message: 'Who was the first Roman emperor?', course_id: courseId },
  });
  assert.equal(sent.status, 200);
  assert.ok(lastGrounding.includes('Mitochondria'));
  assert.ok(!lastGrounding.includes('Augustus'));

  const chats = await call('GET', '/conversations', { token: tokenA });
  assert.equal(chats.body[0].course_id, courseId);
});

test('an empty course searches nothing rather than everything', async () => {
  await call('PUT', `/courses/${courseId}/documents`, { token: tokenA, body: { document_ids: [] } });
  lastGrounding = '';
  const sent = await call('POST', '/chat/stream', {
    token: tokenA,
    body: { message: 'What makes ATP?', course_id: courseId },
  });
  assert.ok(!lastGrounding.includes('Mitochondria'), lastGrounding);
  assert.ok(!sent.body.includes('Answer [1]'), sent.body);
});

test('deleting a course keeps its chats and documents and is audited', async () => {
  assert.equal((await call('DELETE', `/courses/${courseId}`, { token: tokenA })).status, 200);
  const chats = await call('GET', '/conversations', { token: tokenA });
  assert.equal(chats.body.length, 2);
  assert.ok(chats.body.every((c) => c.course_id === null));
  assert.equal((await call('GET', `/documents/${docB}`, { token: tokenA })).status, 200);
  const rows = await db.query(
    `SELECT action FROM audit_logs WHERE entity_type = 'course' AND actor_username = $1 ORDER BY id`,
    [names[0]],
  );
  assert.deepEqual(rows.map((r) => r.action), ['create', 'delete']);
});

test('repeated login attempts are slowed down', async () => {
  const attempt = () => call('POST', '/auth/login', { body: { username: names[1], password: 'wrong-pass-1' } });
  for (let i = 0; i < 10; i++) assert.equal((await attempt()).status, 401);
  const blocked = await attempt();
  assert.equal(blocked.status, 429);
  assert.ok(Number(blocked.headers.get('retry-after')) > 0);
  // someone else signing in from the same address is unaffected
  const other = await call('POST', '/auth/login', { body: { username: names[0], password } });
  assert.equal(other.status, 200);
});

test('the API is documented', async () => {
  const spec = await call('GET', '/docs-json');
  assert.equal(spec.status, 200);
  assert.ok(spec.body.paths['/api/courses']);
  assert.ok(spec.body.components.schemas.CreateCourseDto.properties.name);
});

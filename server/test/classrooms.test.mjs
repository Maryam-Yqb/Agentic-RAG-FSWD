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
const names = [`teach_${stamp}`, `pupil_${stamp}`, `other_${stamp}`];
const password = 'Pass-1234';

let app, base, db, teacher, pupil, other, pupilId, docId, roomId, code, assignmentId;
let grounding = '';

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
  return { status: r.status, body: r.headers.get('content-type')?.includes('json') ? JSON.parse(text) : text };
}

before(async () => {
  app = await NestFactory.create(AppModule, { logger: false });
  configureApp(app);
  const llm = app.get(LlmService);
  llm.complete = async (prompt, options) => {
    if (prompt.includes('multiple-choice study quiz')) {
      return JSON.stringify({
        title: 'Cells',
        questions: [{ question: 'What makes ATP?', options: ['A', 'Mitochondria', 'C', 'D'], correct_index: 1, explanation: 'e' }],
      });
    }
    if (prompt.includes('"sufficient"')) {
      grounding = prompt;
      return JSON.stringify({ sufficient: true });
    }
    return options?.json ? JSON.stringify({ requires_rag: true }) : '';
  };
  llm.stream = async function* () {
    yield 'Mitochondria [Source 1].';
  };
  await app.listen(0, '127.0.0.1');
  base = `http://127.0.0.1:${app.getHttpServer().address().port}/api`;
  db = app.get(DataSource);
  [teacher, pupil, other] = await Promise.all(
    names.map(async (username) => (await call('POST', '/auth/signup', { body: { username, password } })).body.access_token),
  );
  await db.query(`UPDATE users SET role = 'teacher' WHERE username = $1`, [names[0]]);
  pupilId = (await call('GET', '/auth/me', { token: pupil })).body.id;
  const form = new FormData();
  form.append('file', new Blob(['Mitochondria make ATP for the cell.']), 'lesson.txt');
  docId = (await call('POST', '/documents', { token: teacher, form })).body.id;
});

after(async () => {
  await db.query(`DELETE FROM documents WHERE user_id IN (SELECT id FROM users WHERE username = ANY($1))`, [names]);
  await db.query(`DELETE FROM audit_logs WHERE actor_username = ANY($1)`, [names]);
  await db.query(`DELETE FROM users WHERE username = ANY($1)`, [names]);
  await app.close();
});

test('only teachers open classrooms; students join by code', async () => {
  assert.equal((await call('POST', '/classrooms', { token: pupil, body: { name: 'x' } })).status, 403);
  const room = await call('POST', '/classrooms', { token: teacher, body: { name: 'Biology 9' } });
  assert.equal(room.status, 201);
  roomId = room.body.id;
  code = room.body.join_code;
  assert.equal(code.length, 8);

  assert.equal((await call('GET', `/classrooms/${roomId}`, { token: pupil })).status, 404);
  assert.equal((await call('POST', '/classrooms/join', { token: pupil, body: { code: 'WRONG123' } })).status, 404);
  const joined = await call('POST', '/classrooms/join', { token: pupil, body: { code: code.toLowerCase() } });
  assert.equal(joined.status, 201);
  assert.equal(joined.body.join_code, null);
  assert.equal(joined.body.members, undefined);
});

test('class material can be read and asked about by members only', async () => {
  assert.equal((await call('GET', `/documents/${docId}`, { token: pupil })).status, 403);
  await call('PUT', `/classrooms/${roomId}/documents`, { token: teacher, body: { document_ids: [docId] } });

  const seen = await call('GET', `/documents/${docId}`, { token: pupil });
  assert.equal(seen.status, 200);
  assert.equal(seen.body.is_mine, false);
  assert.ok((await call('GET', '/documents', { token: pupil })).body.some((d) => d.id === docId));
  grounding = '';
  await call('POST', '/chat/stream', { token: pupil, body: { message: 'What makes ATP?' } });
  assert.ok(grounding.includes('lesson.txt'));

  // reading does not allow changing, or passing on to a class of one's own
  assert.equal((await call('DELETE', `/documents/${docId}`, { token: pupil })).status, 403);
  assert.equal((await call('GET', `/documents/${docId}`, { token: other })).status, 403);
  assert.equal((await call('PUT', `/classrooms/${roomId}/documents`, { token: pupil, body: { document_ids: [] } })).status, 403);
});

test('an assignment hides answers until submitted and reports scores to the teacher', async () => {
  const quiz = await call('POST', '/study/quizzes', { token: teacher, body: { document_ids: [docId], count: 3 } });
  const made = await call('POST', `/classrooms/${roomId}/assignments`, { token: teacher, body: { quiz_id: quiz.body.id } });
  assert.equal(made.status, 201);
  assignmentId = made.body.id;

  const before = await call('GET', `/assignments/${assignmentId}`, { token: pupil });
  assert.equal(before.body.questions[0].correct_index, undefined);
  assert.equal(before.body.results, undefined);
  assert.equal((await call('GET', `/assignments/${assignmentId}`, { token: other })).status, 404);
  const notes = (await call('GET', '/notifications', { token: pupil })).body;
  assert.ok(notes.some((n) => n.title === 'Assignment: Cells'));

  // Options are shuffled when a quiz is made, so find the right one by its text.
  const right = before.body.questions[0].options.indexOf('Mitochondria');
  const done = await call('POST', `/assignments/${assignmentId}/submit`, { token: pupil, body: { answers: [right] } });
  assert.equal(done.body.score, 1);
  assert.equal(done.body.questions[0].correct_index, right);
  const again = await call('POST', `/assignments/${assignmentId}/submit`, { token: pupil, body: { answers: [0] } });
  assert.equal(again.status, 409);
  const results = (await call('GET', `/assignments/${assignmentId}`, { token: teacher })).body.results;
  assert.deepEqual(results.map((r) => [r.username, r.score]), [[names[1], 1]]);
});

test('leaving a class ends access to its material', async () => {
  assert.equal((await call('DELETE', `/classrooms/${roomId}/members/${pupilId}`, { token: other })).status, 404);
  assert.equal((await call('DELETE', `/classrooms/${roomId}/members/${pupilId}`, { token: pupil })).status, 200);
  assert.equal((await call('GET', `/documents/${docId}`, { token: pupil })).status, 403);
  grounding = '';
  await call('POST', '/chat/stream', { token: pupil, body: { message: 'What makes ATP?' } });
  assert.ok(!grounding.includes('lesson.txt'));
});

test('a shared chat link shows file and page but no passages', async () => {
  await call('POST', '/chat/stream', { token: teacher, body: { message: 'What makes ATP?' } });
  const [chat] = (await call('GET', '/conversations', { token: teacher })).body;
  assert.equal((await call('POST', `/conversations/${chat.id}/share`, { token: other })).status, 403);
  const { share_token } = (await call('POST', `/conversations/${chat.id}/share`, { token: teacher })).body;

  assert.equal((await call('GET', `/conversations/shared/${share_token}`)).status, 401);
  const shared = await call('GET', `/conversations/shared/${share_token}`, { token: other });
  assert.equal(shared.status, 200);
  assert.deepEqual(shared.body.messages[1].sources, [{ index: 1, source: 'lesson.txt', page: 1, unit: 'section' }]);
  assert.ok(!JSON.stringify(shared.body).includes('for the cell'));

  await call('DELETE', `/conversations/${chat.id}/share`, { token: teacher });
  assert.equal((await call('GET', `/conversations/shared/${share_token}`, { token: other })).status, 404);
});

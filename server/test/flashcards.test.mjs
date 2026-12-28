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
const { schedule } = require('../dist/study/schedule');

const stamp = Date.now();
const names = [`cards_a_${stamp}`, `cards_b_${stamp}`];
const password = 'Pass-1234';

let app, base, db, tokenA, tokenB, docId, cardId;
let systemPrompt = '';
let guideCalls = 0;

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
    if (prompt.includes('study flashcards')) {
      return JSON.stringify({ flashcards: [{ front: 'What makes ATP?', back: 'Mitochondria' }, { front: '', back: 'x' }] });
    }
    if (prompt.includes('study guide')) {
      guideCalls++;
      return '## Key terms\n- ATP';
    }
    if (prompt.includes('"sufficient"')) return JSON.stringify({ sufficient: true });
    return options?.json ? JSON.stringify({ requires_rag: true }) : '';
  };
  llm.stream = async function* (messages) {
    systemPrompt = messages[0].content;
    yield 'Hint [1].';
  };

  await app.listen(0, '127.0.0.1');
  base = `http://127.0.0.1:${app.getHttpServer().address().port}/api`;
  db = app.get(DataSource);
  [tokenA, tokenB] = await Promise.all(
    names.map(async (username) => (await call('POST', '/auth/signup', { body: { username, password } })).body.access_token),
  );
  const form = new FormData();
  form.append('file', new Blob(['Mitochondria make ATP for the cell.']), 'cells.txt');
  docId = (await call('POST', '/documents', { token: tokenA, form })).body.id;
});

after(async () => {
  await db.query(`DELETE FROM documents WHERE user_id IN (SELECT id FROM users WHERE username = ANY($1))`, [names]);
  await db.query(`DELETE FROM audit_logs WHERE actor_username = ANY($1)`, [names]);
  await db.query(`DELETE FROM users WHERE username = ANY($1)`, [names]);
  await app.close();
});

test('the schedule spaces cards further apart the better they are recalled', () => {
  const now = new Date('2026-01-01T00:00:00Z');
  const fresh = { ease: 2.5, interval_days: 0, repetitions: 0 };
  const first = schedule(fresh, 'good', now);
  const second = schedule(first, 'good', now);
  const third = schedule(second, 'good', now);
  assert.deepEqual([first.interval_days, second.interval_days, third.interval_days], [1, 3, 8]);
  assert.equal(schedule(fresh, 'easy', now).interval_days, 4);
  const lapse = schedule(third, 'again', now);
  assert.equal(lapse.repetitions, 0);
  assert.equal(lapse.due_at.getTime() - now.getTime(), 10 * 60_000);
});

test('cards are generated from a readable document, skipping incomplete ones', async () => {
  const made = await call('POST', '/study/flashcards/generate', { token: tokenA, body: { document_id: docId } });
  assert.deepEqual([made.status, made.body.created], [201, 1]);
  const [card] = (await call('GET', '/study/flashcards', { token: tokenA })).body;
  assert.equal(card.due, true);
  assert.equal(card.filename, 'cells.txt');
  cardId = card.id;

  const other = await call('POST', '/study/flashcards/generate', { token: tokenB, body: { document_id: docId } });
  assert.equal(other.status, 403);
});

test('reviewing moves a card into the future; others cannot touch it', async () => {
  const reviewed = await call('POST', `/study/flashcards/${cardId}/review`, { token: tokenA, body: { grade: 'good' } });
  assert.equal(reviewed.status, 201);
  assert.equal(reviewed.body.interval_days, 1);
  assert.equal((await call('GET', '/study/flashcards', { token: tokenA })).body[0].due, false);

  assert.equal((await call('GET', '/study/flashcards', { token: tokenB })).body.length, 0);
  assert.equal((await call('POST', `/study/flashcards/${cardId}/review`, { token: tokenB, body: { grade: 'good' } })).status, 403);
  assert.equal((await call('DELETE', `/study/flashcards/${cardId}`, { token: tokenB })).status, 403);
  assert.equal((await call('POST', `/study/flashcards/${cardId}/review`, { token: tokenA, body: { grade: 'no' } })).status, 400);
});

test('cards can be written and edited by hand, and filtered by course', async () => {
  const added = await call('POST', '/study/flashcards', { token: tokenA, body: { front: 'Q', back: 'A' } });
  assert.equal(added.status, 201);
  const edited = await call('PATCH', `/study/flashcards/${added.body.id}`, { token: tokenA, body: { front: 'Q2', back: 'A2' } });
  assert.equal(edited.body.front, 'Q2');

  const course = await call('POST', '/courses', { token: tokenA, body: { name: 'Biology' } });
  await call('PUT', `/courses/${course.body.id}/documents`, { token: tokenA, body: { document_ids: [docId] } });
  const inCourse = await call('GET', `/study/flashcards?course_id=${course.body.id}`, { token: tokenA });
  assert.deepEqual(inCourse.body.map((c) => c.id), [cardId]);
  assert.equal((await call('DELETE', `/study/flashcards/${added.body.id}`, { token: tokenA })).status, 200);
});

test('a study guide is generated once and then reused', async () => {
  const first = await call('POST', `/study/documents/${docId}/guide`, { token: tokenA });
  const second = await call('POST', `/study/documents/${docId}/guide`, { token: tokenA });
  assert.equal(first.body.guide, second.body.guide);
  assert.equal(guideCalls, 1);
});

test('tutor mode changes how the answer is asked for', async () => {
  await call('POST', '/chat/stream', { token: tokenA, body: { message: 'What makes ATP?' } });
  assert.ok(!systemPrompt.includes('tutor'));
  await call('POST', '/chat/stream', { token: tokenA, body: { message: 'What makes ATP?', tutor: true } });
  assert.ok(systemPrompt.includes('never gives the answer on the first try'));

  // once the tutor has asked something, the next message is checked and answered
  const { groundedMessages } = require('../dist/chat/prompts');
  const history = [{ role: 'assistant', content: 'Hint: ... Question: which organelle?' }];
  assert.ok(groundedMessages('the nucleus', history, [], true)[0].content.includes('replying to your last question'));
});

test('deleting the document keeps the cards', async () => {
  assert.equal((await call('DELETE', `/documents/${docId}`, { token: tokenA })).status, 200);
  const cards = (await call('GET', '/study/flashcards', { token: tokenA })).body;
  assert.equal(cards.length, 1);
  assert.equal(cards[0].document_id, null);
});

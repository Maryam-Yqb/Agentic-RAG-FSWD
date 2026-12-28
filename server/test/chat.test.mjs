// The language model is replaced with a script; the database, embeddings,
// search and streaming are real.
import 'dotenv/config';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { after, before, beforeEach, test } from 'node:test';

const require = createRequire(import.meta.url);
const { NestFactory } = require('@nestjs/core');
const { createCanvas } = require('@napi-rs/canvas');
const { AppModule } = require('../dist/app.module');
const { configureApp } = require('../dist/setup');
const { LlmService } = require('../dist/chat/llm.service');
const { DataSource } = require('typeorm');

const names = [`chat_a_${Date.now()}`, `chat_b_${Date.now()}`];
let app, base, owner, other, physicsDocId;
let script, prompts, finalMessages;

const post = (token, path, body) =>
  fetch(base + path, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

async function ask(token, message, conversation_id = null, document_ids = undefined) {
  const r = await post(token, '/chat/stream', { message, conversation_id, document_ids });
  assert.equal(r.status, 200);
  const events = (await r.text())
    .split('\n\n')
    .filter(Boolean)
    .map((block) => {
      const [event, data] = block.split('\n');
      return { event: event.slice('event: '.length), data: JSON.parse(data.slice('data: '.length)) };
    });
  const done = events.at(-1);
  assert.equal(done.event, 'done');
  const text = events.filter((e) => e.event === 'token').map((e) => e.data.text).join('');
  const statuses = events.filter((e) => e.event === 'status').map((e) => e.data.step);
  return { text, statuses, ...done.data };
}

async function uploadImage(token, filename, words) {
  const canvas = createCanvas(1200, 300);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, 1200, 300);
  ctx.fillStyle = '#000';
  ctx.font = '56px sans-serif';
  ctx.fillText(words, 40, 160);
  const form = new FormData();
  form.append('file', new Blob([canvas.toBuffer('image/png')]), filename);
  const r = await fetch(`${base}/documents`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  assert.equal(r.status, 201);
  return r.json();
}

before(async () => {
  app = await NestFactory.create(AppModule, { logger: false });
  configureApp(app);
  const llm = app.get(LlmService);
  llm.complete = async (prompt) => {
    prompts.push(prompt);
    if (prompt.startsWith('A student')) return JSON.stringify({ requires_rag: script.search });
    if (prompt.startsWith('You judge')) return JSON.stringify({ sufficient: script.sufficient, feedback: 'more' });
    if (prompt.includes('"suggestions"')) {
      return JSON.stringify({ suggestions: ['How is resistance defined?', 'Give an example of Ohm law'] });
    }
    return 'what relates voltage and current';
  };
  llm.stream = async function* (messages) {
    finalMessages = messages;
    if (script.fail) throw new Error('secret upstream detail');
    yield 'Voltage follows ';
    yield 'Ohm law [Source 1].';
  };
  await app.listen(0, '127.0.0.1');
  base = `http://127.0.0.1:${app.getHttpServer().address().port}/api`;
  [owner, other] = await Promise.all(
    names.map(async (username) => {
      const r = await post('', '/auth/signup', { username, password: 'pass-1234' });
      return (await r.json()).access_token;
    }),
  );
  physicsDocId = (await uploadImage(owner, 'physics.png', 'Ohm law relates voltage and current')).id;
});

beforeEach(() => {
  script = { search: true, sufficient: true, fail: false };
  prompts = [];
  finalMessages = undefined;
});

after(async () => {
  await app.get(DataSource).query('DELETE FROM audit_logs WHERE actor_username = ANY($1)', [names]);
  await app.get(DataSource).query('DELETE FROM users WHERE username = ANY($1)', [names]);
  await app.close();
});

test('answers from the documents and cites file and page', async () => {
  const reply = await ask(owner, 'What relates voltage and current?');
  assert.equal(reply.text, 'Voltage follows Ohm law [Source 1].');
  assert.equal(reply.citations.length, 1);
  assert.equal(reply.citations[0].source, 'physics.png');
  assert.equal(reply.citations[0].page, 1);
  assert.match(finalMessages[1].content, /physics\.png, page 1/);

  const saved = await fetch(`${base}/conversations/${reply.conversation_id}/messages`, {
    headers: { Authorization: `Bearer ${owner}` },
  }).then((r) => r.json());
  assert.deepEqual(saved.map((m) => m.role), ['user', 'assistant']);
  assert.deepEqual(JSON.parse(saved[1].citations), reply.citations);

  // another student cannot post into this chat
  const r = await post(other, '/chat/stream', { message: 'hi', conversation_id: reply.conversation_id });
  assert.equal(r.status, 403);
});

test("never searches another student's documents", async () => {
  const reply = await ask(other, 'What relates voltage and current?');
  assert.ok(!reply.citations.some((c) => c.source === 'physics.png'));

  await uploadImage(other, 'biology.png', 'Cells divide by mitosis');
  const own = await ask(other, 'What relates voltage and current?');
  assert.ok(!own.citations.some((c) => c.source === 'physics.png'));
});

test('retries three times, then says it found nothing', async () => {
  script.sufficient = false;
  const reply = await ask(owner, 'Who won the 1966 World Cup?');
  assert.match(reply.text, /couldn't find enough/);
  assert.deepEqual(reply.citations, []);
  assert.equal(prompts.filter((p) => p.startsWith('You judge')).length, 4);
});

test('answers small talk without searching', async () => {
  script.search = false;
  const reply = await ask(owner, 'hello');
  assert.deepEqual(reply.citations, []);
  assert.ok(!prompts.some((p) => p.startsWith('You judge')));
});

test('reports a model failure without leaking details', async () => {
  script.fail = true;
  const reply = await ask(owner, 'What is Ohm law?');
  assert.match(reply.text, /Something went wrong/);
  assert.doesNotMatch(reply.text, /secret/);
});

test('streams agentic steps, supports document scoping, follow-up suggestions, and message feedback', async () => {
  const reply = await ask(owner, 'What relates voltage and current?', null, [physicsDocId]);
  assert.ok(reply.statuses.includes('routing'));
  assert.ok(reply.statuses.includes('retrieving'));
  assert.ok(reply.statuses.includes('reranking'));
  assert.ok(reply.statuses.includes('grading'));
  assert.ok(reply.statuses.includes('generating_grounded'));
  assert.equal(reply.citations.length, 1);
  assert.equal(reply.citations[0].source, 'physics.png');
  assert.deepEqual(reply.suggestions, ['How is resistance defined?', 'Give an example of Ohm law']);
  assert.ok(reply.message_id);

  const up = await fetch(`${base}/conversations/${reply.conversation_id}/messages/${reply.message_id}/feedback`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${owner}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ feedback: 'up' }),
  });
  assert.equal(up.status, 200);
  assert.equal((await up.json()).feedback, 'up');

  const forbidden = await fetch(`${base}/conversations/${reply.conversation_id}/messages/${reply.message_id}/feedback`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${other}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ feedback: 'down' }),
  });
  assert.equal(forbidden.status, 403);

  const saved = await fetch(`${base}/conversations/${reply.conversation_id}/messages`, {
    headers: { Authorization: `Bearer ${owner}` },
  }).then((r) => r.json());
  assert.equal(saved[1].feedback, 'up');

  // Add a second turn, then edit the first user prompt and verify later messages are replaced
  await ask(owner, 'Follow-up question', reply.conversation_id);
  const edited = await post(owner, '/chat/stream', {
    conversation_id: reply.conversation_id,
    edit_message_id: reply.user_message_id,
    message: 'Edited Ohm law question',
  });
  assert.equal(edited.status, 200);
  await edited.text();

  const afterEdit = await fetch(`${base}/conversations/${reply.conversation_id}/messages`, {
    headers: { Authorization: `Bearer ${owner}` },
  }).then((r) => r.json());
  assert.equal(afterEdit.length, 2);
  assert.equal(afterEdit[0].id, reply.user_message_id);
  assert.equal(afterEdit[0].content, 'Edited Ohm law question');
  assert.equal(afterEdit[1].role, 'assistant');
});

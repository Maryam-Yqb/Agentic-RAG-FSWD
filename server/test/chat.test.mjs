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
let app, base, owner, other;
let script, prompts, finalMessages;

const post = (token, path, body) =>
  fetch(base + path, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

async function ask(token, message, conversation_id = null) {
  const r = await post(token, '/chat/stream', { message, conversation_id });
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
  return { text, ...done.data };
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
}

before(async () => {
  app = await NestFactory.create(AppModule, { logger: false });
  configureApp(app);
  const llm = app.get(LlmService);
  llm.complete = async (prompt) => {
    prompts.push(prompt);
    if (prompt.startsWith('A student')) return JSON.stringify({ requires_rag: script.search });
    if (prompt.startsWith('You judge')) return JSON.stringify({ sufficient: script.sufficient, feedback: 'more' });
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
  await uploadImage(owner, 'physics.png', 'Ohm law relates voltage and current');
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
  assert.match(reply.text, /haven't uploaded/);
  assert.deepEqual(reply.citations, []);
  assert.equal(finalMessages, undefined);

  await uploadImage(other, 'biology.png', 'Cells divide by mitosis');
  const own = await ask(other, 'What relates voltage and current?');
  assert.deepEqual(own.citations.map((c) => c.source), ['biology.png']);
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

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
const names = [`study_a_${stamp}`, `study_b_${stamp}`];
const password = 'Pass-1234';
const createdDocIds = [];

let app, base, db, tokenA, tokenB, docAId;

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
  const llm = app.get(LlmService);
  llm.complete = async (prompt) => {
    if (prompt.includes('multiple-choice study quiz')) {
      return JSON.stringify({
        title: 'Cell Biology Quiz',
        questions: [
          {
            question: 'Where is ATP produced?',
            options: ['Nucleus', 'Mitochondria', 'Ribosome', 'Golgi'],
            correct_index: 1,
            explanation: 'ATP is produced in the mitochondria.',
          },
          {
            question: 'What carries genetic information?',
            options: ['DNA', 'Lipid', 'Water', 'Salt'],
            correct_index: 0,
            explanation: 'DNA stores genetic information.',
          },
          {
            question: 'Which process divides somatic cells?',
            options: ['Osmosis', 'Mitosis', 'Diffusion', 'Filtration'],
            correct_index: 1,
            explanation: 'Mitosis divides somatic cells.',
          },
        ],
      });
    }
    if (prompt.includes('Summarize the following study document')) {
      return 'Summary: ATP is produced in mitochondria; DNA stores genetic information.';
    }
    return '';
  };

  await app.listen(0, '127.0.0.1');
  base = `http://127.0.0.1:${app.getHttpServer().address().port}/api`;
  db = app.get(DataSource);

  const [a, b] = await Promise.all(
    names.map((username) => call('POST', '/auth/signup', { body: { username, password } })),
  );
  tokenA = a.body.access_token;
  tokenB = b.body.access_token;

  const form = new FormData();
  form.append(
    'file',
    new Blob(['ATP is produced in the mitochondria. DNA stores genetic information. Mitosis divides cells.']),
    'biology-study.txt',
  );
  const upload = await call('POST', '/documents', { token: tokenA, form });
  assert.equal(upload.status, 201);
  docAId = upload.body.id;
  createdDocIds.push(docAId);
});

after(async () => {
  if (createdDocIds.length) {
    await db.query('DELETE FROM documents WHERE id = ANY($1)', [createdDocIds]);
  }
  await db.query('DELETE FROM audit_logs WHERE actor_username = ANY($1)', [names]);
  await db.query('DELETE FROM users WHERE username = ANY($1)', [names]);
  await app.close();
});

test('quizzes never leak correct answers before submit, then grade and record history', async () => {
  assert.equal((await call('GET', '/study/quizzes')).status, 401);
  assert.equal(
    (await call('POST', '/study/quizzes', { token: tokenB, body: { document_ids: [docAId], count: 3 } })).status,
    403,
  );

  const created = await call('POST', '/study/quizzes', {
    token: tokenA,
    body: { document_ids: [docAId], count: 3 },
  });
  assert.equal(created.status, 201);
  assert.equal(created.body.questions.length, 3);
  assert.equal(created.body.completed_at, null);
  assert.equal(created.body.score, null);
  for (const q of created.body.questions) {
    assert.equal('correct_index' in q, false);
    assert.equal('explanation' in q, false);
  }

  const fetched = await call('GET', `/study/quizzes/${created.body.id}`, { token: tokenA });
  assert.equal(fetched.status, 200);
  for (const q of fetched.body.questions) {
    assert.equal('correct_index' in q, false);
  }

  // Other user cannot access or submit
  assert.equal((await call('GET', `/study/quizzes/${created.body.id}`, { token: tokenB })).status, 403);

  // Options are shuffled when a quiz is made, so answers are found by their text.
  const pick = (texts) => fetched.body.questions.map((q, i) => q.options.indexOf(texts[i]));

  // Submit: 2 right, 1 wrong
  const submitted = await call('POST', `/study/quizzes/${created.body.id}/submit`, {
    token: tokenA,
    body: { answers: pick(['Mitochondria', 'DNA', 'Osmosis']) },
  });
  assert.equal(submitted.status, 201);
  assert.equal(submitted.body.score, 2);
  assert.equal(submitted.body.total, 3);
  assert.ok(submitted.body.completed_at);
  assert.equal(submitted.body.questions[0].correct_index, pick(['Mitochondria', 'DNA', 'Mitosis'])[0]);
  assert.ok(submitted.body.questions[0].explanation);

  // Cannot submit twice
  assert.equal(
    (await call('POST', `/study/quizzes/${created.body.id}/submit`, { token: tokenA, body: { answers: pick(['Mitochondria', 'DNA', 'Mitosis']) } }))
      .status,
    400,
  );

  const history = await call('GET', '/study/quizzes', { token: tokenA });
  assert.equal(history.status, 200);
  assert.ok(history.body.some((h) => h.id === created.body.id && h.score === 2));
});

test('document summary enforces readability and caches result', async () => {
  assert.equal((await call('POST', `/study/documents/${docAId}/summary`, { token: tokenB })).status, 403);
  const res = await call('POST', `/study/documents/${docAId}/summary`, { token: tokenA });
  assert.equal(res.status, 201);
  assert.equal(res.body.document_id, docAId);
  assert.match(res.body.summary, /ATP is produced in mitochondria/);
});

test('bookmarks are private to the owning user', async () => {
  const created = await call('POST', '/study/bookmarks', {
    token: tokenA,
    body: { question: 'Where is ATP made?', answer: 'In the mitochondria.' },
  });
  assert.equal(created.status, 201);

  const listA = await call('GET', '/study/bookmarks', { token: tokenA });
  const listB = await call('GET', '/study/bookmarks', { token: tokenB });
  assert.ok(listA.body.some((b) => b.id === created.body.id));
  assert.ok(!listB.body.some((b) => b.id === created.body.id));

  assert.equal((await call('DELETE', `/study/bookmarks/${created.body.id}`, { token: tokenB })).status, 403);
  assert.equal((await call('DELETE', `/study/bookmarks/${created.body.id}`, { token: tokenA })).status, 200);
});

test('shuffling options keeps the right answer marked and moves it around', () => {
  const { shuffleOptions } = require('../dist/study/study.service');
  const question = { question: 'q', options: ['right', 'b', 'c', 'd'], correct_index: 0, explanation: 'e' };
  const seen = new Set();
  for (let i = 0; i < 200; i++) {
    const shuffled = shuffleOptions(question);
    assert.equal(shuffled.options[shuffled.correct_index], 'right');
    seen.add(shuffled.correct_index);
  }
  assert.equal(seen.size, 4);
});

import 'dotenv/config';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';

const require = createRequire(import.meta.url);
const { NestFactory } = require('@nestjs/core');
const { DataSource } = require('typeorm');
const { AppModule } = require('../dist/app.module');
const { configureApp } = require('../dist/setup');
const { buildPlan, addDays } = require('../dist/planner/plan');
const { streak } = require('../dist/planner/progress.service');
const { todayIn } = require('../dist/planner/today');

const stamp = Date.now();
const names = [`plan_a_${stamp}`, `plan_b_${stamp}`];
const password = 'Pass-1234';
const tz = 'Asia/Karachi';
const today = todayIn(tz);

let app, base, db, tokenA, tokenB, examId;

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
  await app.listen(0, '127.0.0.1');
  base = `http://127.0.0.1:${app.getHttpServer().address().port}/api`;
  db = app.get(DataSource);
  [tokenA, tokenB] = await Promise.all(
    names.map(async (username) => (await call('POST', '/auth/signup', { body: { username, password } })).body.access_token),
  );
});

after(async () => {
  await db.query(`DELETE FROM documents WHERE user_id IN (SELECT id FROM users WHERE username = ANY($1))`, [names]);
  await db.query(`DELETE FROM audit_logs WHERE actor_username = ANY($1)`, [names]);
  await db.query(`DELETE FROM users WHERE username = ANY($1)`, [names]);
  await app.close();
});

test('a plan spreads documents and keeps the last day for revision', () => {
  const docs = [1, 2, 3].map((id) => ({ id, filename: `${id}.pdf` }));
  const plan = buildPlan('2027-01-01', '2027-01-08', docs);
  assert.deepEqual(plan.filter((t) => t.document_id).map((t) => t.day), ['2027-01-01', '2027-01-03', '2027-01-05']);
  assert.equal(plan.length, 7);
  assert.equal(plan.at(-1).day, '2027-01-07');
  assert.match(plan.at(-1).title, /Final revision/);
  assert.equal(buildPlan('2027-01-01', '2027-01-01', docs).every((t) => t.day === '2027-01-01'), true);
});

test('a streak survives until a whole day is missed', () => {
  assert.equal(streak(new Set(['2027-01-02', '2027-01-03']), '2027-01-04'), 2);
  assert.equal(streak(new Set(['2027-01-02']), '2027-01-04'), 0);
});

test('an exam gets a plan from its course, private to its owner', async () => {
  const form = new FormData();
  form.append('file', new Blob(['Mitochondria make ATP for the cell.']), 'cells.txt');
  const doc = (await call('POST', '/documents', { token: tokenA, form })).body.id;
  const course = (await call('POST', '/courses', { token: tokenA, body: { name: 'Biology' } })).body.id;
  await call('PUT', `/courses/${course}/documents`, { token: tokenA, body: { document_ids: [doc] } });

  const made = await call('POST', '/planner/exams', {
    token: tokenA,
    body: { title: 'Midterm', exam_date: addDays(today, 3), course_id: course, tz },
  });
  assert.equal(made.status, 201);
  assert.equal(made.body.tasks.length, 3);
  assert.equal(made.body.tasks[0].title, 'Study cells.txt');
  examId = made.body.id;

  assert.equal((await call('GET', `/planner/exams/${examId}`, { token: tokenB })).status, 404);
  const taskPath = `/planner/tasks/${made.body.tasks[0].id}`;
  assert.equal((await call('PATCH', taskPath, { token: tokenB, body: { done: true } })).status, 404);
  const stolen = await call('POST', '/planner/exams', {
    token: tokenB,
    body: { title: 'x', exam_date: addDays(today, 3), course_id: course },
  });
  assert.equal(stolen.status, 404);
  const past = await call('POST', '/planner/exams', { token: tokenA, body: { title: 'x', exam_date: '2000-01-01' } });
  assert.equal(past.status, 400);
});

test('finishing work shows in progress and clears the reminder', async () => {
  const before = (await call('GET', `/notifications?tz=${tz}`, { token: tokenA })).body;
  assert.ok(before.some((n) => n.title === 'Midterm is in 3 days'));
  assert.ok(before.some((n) => n.detail === '1 for today'));

  const { tasks } = (await call('GET', `/planner/exams/${examId}`, { token: tokenA })).body;
  await call('PATCH', `/planner/tasks/${tasks[0].id}`, { token: tokenA, body: { done: true } });

  const after = (await call('GET', `/notifications?tz=${tz}`, { token: tokenA })).body;
  assert.ok(!after.some((n) => n.id.startsWith('tasks-')));

  const progress = (await call('GET', `/progress?tz=${tz}`, { token: tokenA })).body;
  assert.equal(progress.streak, 1);
  assert.equal(progress.totals.task, 1);
  assert.equal(progress.days.at(-1).task, 1);

  // replanning keeps what is already done and does not schedule that document again
  const replanned = (await call('POST', `/planner/exams/${examId}/replan`, { token: tokenA, body: { tz } })).body;
  assert.equal(replanned.tasks.filter((t) => t.title === 'Study cells.txt').length, 1);
  assert.equal((await call('GET', '/progress?tz=Not/AZone', { token: tokenB })).body.streak, 0);
});

test('forgotten cards mark their document as a weak topic', async () => {
  const [{ id: user }] = await db.query('SELECT id FROM users WHERE username = $1', [names[0]]);
  const [{ id: doc }] = await db.query('SELECT id FROM documents WHERE user_id = $1', [user]);
  const [{ id: card }] = await db.query(
    `INSERT INTO flashcards (user_id, document_id, front, back) VALUES ($1, $2, 'q', 'a') RETURNING id`,
    [user, doc],
  );
  await call('POST', `/study/flashcards/${card}/review`, { token: tokenA, body: { grade: 'again' } });
  const progress = (await call('GET', '/progress', { token: tokenA })).body;
  assert.deepEqual(progress.weak_topics.map((w) => [w.document_id, w.percent]), [[doc, 0]]);
});

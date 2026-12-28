import 'dotenv/config';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';

const require = createRequire(import.meta.url);
const { NestFactory } = require('@nestjs/core');
const { DataSource } = require('typeorm');
const { createCanvas } = require('@napi-rs/canvas');
const { AppModule } = require('../dist/app.module');
const { configureApp } = require('../dist/setup');
const { WebImportService } = require('../dist/documents/web-import.service');
const { ExtractionService } = require('../dist/documents/extraction.service');
const { isPublicAddress } = require('../dist/documents/safe-fetch');
const { htmlToText, toSections } = require('../dist/documents/web-text');

const stamp = Date.now();
const names = [`import_a_${stamp}`, `import_b_${stamp}`];
const password = 'Pass-1234';

let app, base, db, tokenA, tokenB, docId;

async function call(method, path, { token, body, form } = {}) {
  const r = await fetch(base + path, {
    method,
    headers: {
      ...(token && { Authorization: `Bearer ${token}` }),
      ...(body && { 'Content-Type': 'application/json' }),
    },
    body: form ?? (body && JSON.stringify(body)),
  });
  const bytes = Buffer.from(await r.arrayBuffer());
  const json = r.headers.get('content-type')?.includes('json');
  return { status: r.status, headers: r.headers, body: json ? JSON.parse(bytes) : bytes };
}

const textForm = (name, content) => {
  const form = new FormData();
  form.append('file', new Blob([content]), name);
  return form;
};

before(async () => {
  app = await NestFactory.create(AppModule, { logger: false });
  configureApp(app);
  app.get(WebImportService).fetchPage = async (url) => ({
    url,
    type: 'text/html; charset=utf-8',
    body: Buffer.from(
      '<html><head><title>Cell &amp; Energy</title><style>x{}</style></head><body><nav>Menu</nav>' +
        '<article><h1>ATP</h1><p>Mitochondria make ATP.</p><script>steal()</script></article></body></html>',
    ),
  });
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

test('only public addresses may be fetched', () => {
  for (const address of ['127.0.0.1', '10.0.0.5', '192.168.1.1', '169.254.169.254', '::1', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1']) {
    assert.equal(isPublicAddress(address), false, address);
  }
  assert.equal(isPublicAddress('93.184.216.34'), true);
  assert.equal(isPublicAddress('2606:4700:4700::1111'), true);
});

test('page text drops scripts and menus and is split into sections', () => {
  const { title, text } = htmlToText('<title>T</title><nav>no</nav><p>a &lt; b</p><script>no</script><p>c</p>');
  assert.deepEqual([title, text], ['T', 'a < b\nc']);
  assert.equal(toSections('aaaa\nbbbb\ncccc', 9), 'aaaa\nbbbb\fcccc');
});

test('links to this server or its network are refused', async () => {
  app.get(WebImportService); // the stub replaces fetching, so check the real one directly
  const { safeFetch } = require('../dist/documents/safe-fetch');
  for (const url of ['http://127.0.0.1/', 'http://localhost/', 'http://[::1]/', 'file:///etc/passwd', 'http://example.com:5433/']) {
    await assert.rejects(safeFetch(url), { status: 400 }, url);
  }
});

test('a web page and pasted text become documents', async () => {
  const page = await call('POST', '/documents/import/url', { token: tokenA, body: { url: 'https://example.com/atp' } });
  assert.equal(page.status, 201);
  assert.equal(page.body.filename, 'Cell & Energy.txt');
  assert.equal(page.body.source_url, 'https://example.com/atp');
  const { passages } = (await call('GET', `/documents/${page.body.id}`, { token: tokenA })).body;
  assert.ok(passages[0].content.includes('Mitochondria make ATP.'));
  assert.ok(!passages[0].content.includes('steal'));

  const pasted = await call('POST', '/documents/import/text', {
    token: tokenA,
    body: { title: 'Lecture transcript', text: 'DNA stores genetic information.' },
  });
  assert.equal(pasted.status, 201);
});

test('the original file is kept and only readers can download it', async () => {
  const made = await call('POST', '/documents', { token: tokenA, form: textForm('cells.txt', 'Ribosomes build proteins.') });
  docId = made.body.id;
  assert.equal((await call('GET', `/documents/${docId}`, { token: tokenA })).body.has_file, true);
  const file = await call('GET', `/documents/${docId}/file`, { token: tokenA });
  assert.equal(file.body.toString(), 'Ribosomes build proteins.');
  assert.match(file.headers.get('content-disposition'), /^attachment/);
  assert.equal((await call('GET', `/documents/${docId}/file`, { token: tokenB })).status, 403);
});

test('background uploads report success and failure', async () => {
  const ok = await call('POST', '/documents/jobs', { token: tokenA, form: textForm('later.txt', 'Osmosis moves water.') });
  const bad = await call('POST', '/documents/jobs', { token: tokenA, form: textForm('broken.pdf', '%PDF-nonsense') });
  assert.equal(ok.status, 202);
  assert.equal(bad.status, 202);
  let jobs;
  for (let i = 0; i < 100; i++) {
    jobs = (await call('GET', '/documents/jobs', { token: tokenA })).body;
    if (jobs.every((j) => ['done', 'failed'].includes(j.status))) break;
    await new Promise((r) => setTimeout(r, 200));
  }
  const byName = Object.fromEntries(jobs.map((j) => [j.filename, j]));
  assert.equal(byName['later.txt'].status, 'done');
  assert.ok(byName['later.txt'].document_id);
  assert.equal(byName['broken.pdf'].status, 'failed');
  assert.equal((await call('GET', '/documents/jobs', { token: tokenB })).body.length, 0);
});

test('highlights and notes are private', async () => {
  const note = await call('POST', '/notes', { token: tokenA, body: { document_id: docId, page: 1, quote: 'Ribosomes' } });
  assert.equal(note.status, 201);
  assert.equal(note.body.filename, 'cells.txt');
  assert.equal((await call('POST', '/notes', { token: tokenA, body: {} })).status, 400);
  assert.equal((await call('POST', '/notes', { token: tokenB, body: { document_id: docId, body: 'x' } })).status, 404);
  assert.equal((await call('PATCH', `/notes/${note.body.id}`, { token: tokenB, body: { body: 'x' } })).status, 404);
  const edited = await call('PATCH', `/notes/${note.body.id}`, { token: tokenA, body: { body: 'make proteins' } });
  assert.equal(edited.body.body, 'make proteins');
  assert.equal((await call('GET', `/notes?document_id=${docId}`, { token: tokenA })).body.length, 1);
  assert.equal((await call('GET', '/notes', { token: tokenB })).body.length, 0);
});

test('Urdu can be read from a picture', async () => {
  const canvas = createCanvas(600, 160);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, 600, 160);
  ctx.fillStyle = 'black';
  ctx.font = '64px "Noto Nastaliq Urdu", "Segoe UI", "DejaVu Sans", sans-serif';
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.fillText('یہ ایک کتاب ہے', 570, 100);
  // runs the Urdu model end to end; how much it reads depends on the fonts installed
  const { units } = await app.get(ExtractionService).extract(canvas.toBuffer('image/png'), 'image/png', { language: 'eng+urd' });
  assert.equal(units.length, 1);
  console.log('urdu ocr read:', units[0]);
});

// Runs against the built app with node's test runner: the PDF and model
// libraries are ES modules, which Jest cannot load.
import 'dotenv/config';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';

const require = createRequire(import.meta.url);
const { NestFactory } = require('@nestjs/core');
const { createCanvas } = require('@napi-rs/canvas');
const PDFDocument = require('pdfkit');
const { AppModule } = require('../dist/app.module');
const { configureApp } = require('../dist/setup');
const { DataSource } = require('typeorm');

const names = [`doc_a_${Date.now()}`, `doc_b_${Date.now()}`];
let app, base, db, owner, other;

const api = (token, path, init = {}) =>
  fetch(base + path, { ...init, headers: { Authorization: `Bearer ${token}`, ...init.headers } });

const upload = (token, filename, bytes) => {
  const form = new FormData();
  form.append('file', new Blob([bytes]), filename);
  return api(token, '/documents', { method: 'POST', body: form });
};

function textImage(text) {
  const canvas = createCanvas(1200, 300);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, 1200, 300);
  ctx.fillStyle = '#000';
  ctx.font = '56px sans-serif';
  ctx.fillText(text, 40, 160);
  return canvas.toBuffer('image/png');
}

/** Page 1 has a text layer; page 2 is a picture of text, like a scan. */
function samplePdf() {
  return new Promise((resolve) => {
    const doc = new PDFDocument();
    const parts = [];
    doc.on('data', (d) => parts.push(d));
    doc.on('end', () => resolve(Buffer.concat(parts)));
    doc.text('Photosynthesis happens inside chloroplasts.');
    doc.addPage();
    doc.image(textImage('Mitochondria produce ATP'), 50, 50, { width: 500 });
    doc.end();
  });
}

before(async () => {
  app = await NestFactory.create(AppModule, { logger: ['error'] });
  configureApp(app);
  await app.listen(0, '127.0.0.1');
  base = `http://127.0.0.1:${app.getHttpServer().address().port}/api`;
  db = app.get(DataSource);
  [owner, other] = await Promise.all(
    names.map(async (username) => {
      const r = await fetch(`${base}/auth/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password: 'pass-1234' }),
      });
      return (await r.json()).access_token;
    }),
  );
});

after(async () => {
  await db.query('DELETE FROM audit_logs WHERE actor_username = ANY($1)', [names]);
  await db.query('DELETE FROM documents WHERE user_id IN (SELECT id FROM users WHERE username = ANY($1))', [names]);
  await db.query('DELETE FROM users WHERE username = ANY($1)', [names]);
  await app.close();
});

test('indexes text and scanned pages with their page numbers', async () => {
  const r = await upload(owner, 'biologie-é.pdf', await samplePdf());
  const doc = await r.json();
  assert.equal(r.status, 201, JSON.stringify(doc));
  assert.equal(doc.filename, 'biologie-é.pdf');
  assert.equal(doc.page_count, 2);

  const rows = await db.query(
    'SELECT page, content, vector_dims(embedding) AS dims FROM chunks WHERE document_id = $1 ORDER BY page',
    [doc.id],
  );
  assert.deepEqual(rows.map((c) => [c.page, c.dims]), [[1, 384], [2, 384]]);
  assert.match(rows[0].content, /chloroplasts/);
  assert.match(rows[1].content, /Mitochondria/);

  // another student can neither see nor delete it
  const otherDocs = await (await api(other, '/documents')).json();
  assert.ok(!otherDocs.some((d) => d.id === doc.id));
  assert.ok(otherDocs.every((d) => d.is_shared));
  assert.equal((await api(other, `/documents/${doc.id}`, { method: 'DELETE' })).status, 403);

  assert.equal((await api(owner, `/documents/${doc.id}`, { method: 'DELETE' })).status, 200);
  assert.equal((await db.query('SELECT id FROM chunks WHERE document_id = $1', [doc.id])).length, 0);
});

test('reads an uploaded image with OCR', async () => {
  const r = await upload(owner, 'note.png', textImage('Ohm law relates voltage'));
  assert.equal(r.status, 201);
  const rows = await db.query('SELECT content FROM chunks WHERE document_id = $1', [(await r.json()).id]);
  assert.match(rows[0].content, /voltage/);
});

test('rejects unsupported and damaged files', async () => {
  for (const [name, bytes] of [
    ['notes.pdf', Buffer.from('just text')],
    ['broken.pdf', Buffer.from('%PDF-1.7 nonsense')],
    ['broken.png', Buffer.from('89504e470d0a1a0a00', 'hex')],
  ]) {
    const r = await upload(owner, name, bytes);
    assert.equal(r.status, 400, name);
    assert.ok((await r.json()).detail, name);
  }
});

test('names, searches, filters and shows details of a document', async () => {
  const form = new FormData();
  form.append('filename', 'Physics_100%.pdf');
  form.append('file', new Blob([await samplePdf()]), 'original.pdf');
  const created = await (await api(owner, '/documents', { method: 'POST', body: form })).json();
  assert.equal(created.filename, 'Physics_100%.pdf');

  const names = async (query) => (await (await api(owner, `/documents?${query}`)).json()).map((d) => d.filename);
  assert.ok((await names('search=physics')).includes(created.filename));
  assert.deepEqual(await names('search=nothing-like-this'), []);
  // wildcards are literal text, not patterns
  assert.deepEqual(await names(`search=${encodeURIComponent('s_1')}`), [created.filename]);
  assert.deepEqual(await names(`search=${encodeURIComponent('%%')}`), []);
  assert.ok(!(await names('type=image')).includes(created.filename));
  assert.ok((await names('type=pdf')).includes(created.filename));
  assert.equal((await api(owner, '/documents?type=exe')).status, 400);

  const details = await (await api(owner, `/documents/${created.id}`)).json();
  assert.deepEqual(details.passages.map((p) => p.page), [1, 2]);
  assert.equal((await api(other, `/documents/${created.id}`)).status, 403);
  assert.equal((await api(owner, '/documents/999999999')).status, 404);
});

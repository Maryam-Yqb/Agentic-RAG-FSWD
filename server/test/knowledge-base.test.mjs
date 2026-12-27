// Covers DOCX/PPTX/TXT extraction, shared knowledge base permissions,
// citations with page/slide/section, and CLI ingest behavior.
import 'dotenv/config';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';

const require = createRequire(import.meta.url);
const JSZip = require('jszip');
const { NestFactory } = require('@nestjs/core');
const { createCanvas } = require('@napi-rs/canvas');
const { DataSource } = require('typeorm');
const { AppModule } = require('../dist/app.module');
const { configureApp } = require('../dist/setup');
const { LlmService } = require('../dist/chat/llm.service');
const { DocumentsService } = require('../dist/documents/documents.service');
const { ingestDirectory } = require('../dist/database/ingest');

const stamp = Date.now();
const names = [`kb_admin_${stamp}`, `kb_user1_${stamp}`, `kb_user2_${stamp}`];
let app, base, db, adminToken, user1Token, user2Token;
let tempDir;
const createdDocIds = [];

function textImage(text) {
  const canvas = createCanvas(1000, 220);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, 1000, 220);
  ctx.fillStyle = '#000';
  ctx.font = '52px sans-serif';
  ctx.fillText(text, 30, 130);
  return canvas.toBuffer('image/png');
}

async function makeDocx(sections, imageBytes) {
  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8"?>
     <Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
       <Default Extension="xml" ContentType="application/xml"/>
       <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
       <Default Extension="png" ContentType="image/png"/>
       <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
     </Types>`,
  );
  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8"?>
     <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
       <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
     </Relationships>`,
  );

  if (imageBytes) {
    zip.file('word/media/image1.png', imageBytes);
    zip.file(
      'word/_rels/document.xml.rels',
      `<?xml version="1.0" encoding="UTF-8"?>
       <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
         <Relationship Id="rImg1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image1.png"/>
       </Relationships>`,
    );
  }

  const bodyXml = sections
    .map(
      (sec, idx) => `
      <w:p>
        <w:pPr><w:pStyle w:val="Heading1"/></w:pPr>
        <w:r><w:t>${sec.heading}</w:t></w:r>
      </w:p>
      <w:p>
        <w:r><w:t>${sec.body}</w:t></w:r>
        ${idx === 0 && imageBytes ? '<w:r><w:drawing><a:blip xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:embed="rImg1"/></w:drawing></w:r>' : ''}
      </w:p>`,
    )
    .join('');

  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
     <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
       <w:body>${bodyXml}</w:body>
     </w:document>`,
  );
  return zip.generateAsync({ type: 'nodebuffer' });
}

async function makePptx(slides, imageBytes) {
  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8"?>
     <Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
       <Default Extension="xml" ContentType="application/xml"/>
       <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
       <Default Extension="png" ContentType="image/png"/>
     </Types>`,
  );
  zip.file('ppt/presentation.xml', `<p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"/>`);

  if (imageBytes) {
    zip.file('ppt/media/slideimg.png', imageBytes);
    zip.file(
      'ppt/slides/_rels/slide2.xml.rels',
      `<?xml version="1.0" encoding="UTF-8"?>
       <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
         <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/slideimg.png"/>
       </Relationships>`,
    );
  }

  slides.forEach((text, i) => {
    zip.file(
      `ppt/slides/slide${i + 1}.xml`,
      `<?xml version="1.0" encoding="UTF-8"?>
       <p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
         <p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>${text}</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld>
       </p:sld>`,
    );
  });

  return zip.generateAsync({ type: 'nodebuffer' });
}

const api = (token, path, init = {}) =>
  fetch(base + path, { ...init, headers: { Authorization: `Bearer ${token}`, ...init.headers } });

const upload = (token, filename, bytes, shared = false) => {
  const form = new FormData();
  if (shared) form.append('shared', 'true');
  form.append('file', new Blob([bytes]), filename);
  return api(token, '/documents', { method: 'POST', body: form });
};

before(async () => {
  app = await NestFactory.create(AppModule, { logger: false });
  configureApp(app);
  const llm = app.get(LlmService);
  llm.complete = async (prompt) => {
    if (prompt.startsWith('A student')) return JSON.stringify({ requires_rag: true });
    if (prompt.startsWith('You judge')) return JSON.stringify({ sufficient: true, feedback: '' });
    return 'Quantum mechanics wave function';
  };
  llm.stream = async function* () {
    yield 'Found in shared notes [Source 1].';
  };

  await app.listen(0, '127.0.0.1');
  base = `http://127.0.0.1:${app.getHttpServer().address().port}/api`;
  db = app.get(DataSource);

  const tokens = await Promise.all(
    names.map(async (username) => {
      const r = await fetch(`${base}/auth/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password: 'pass-1234' }),
      });
      return (await r.json()).access_token;
    }),
  );
  await db.query(`UPDATE users SET role = 'admin' WHERE username = $1`, [names[0]]);
  [adminToken, user1Token, user2Token] = tokens;
  tempDir = mkdtempSync(join(tmpdir(), `kb-test-${stamp}-`));
});

after(async () => {
  if (createdDocIds.length) {
    await db.query('DELETE FROM documents WHERE id = ANY($1)', [createdDocIds]);
    await db.query(`DELETE FROM audit_logs WHERE entity_type = 'document' AND entity_id = ANY($1)`, [createdDocIds]);
  }
  await db.query('DELETE FROM audit_logs WHERE actor_username = ANY($1)', [names]);
  await db.query('DELETE FROM users WHERE username = ANY($1)', [names]);
  if (tempDir) rmSync(tempDir, { recursive: true, force: true });
  await app.close();
});

test('extracts DOCX by section and PPTX slide by slide with embedded image OCR', async () => {
  const docxBytes = await makeDocx(
    [
      { heading: 'Introduction', body: 'Thermodynamics studies heat and energy.' },
      { heading: 'Entropy', body: 'Entropy measures disorder in a system.' },
    ],
    textImage('Enthalpy equals internal energy'),
  );
  const rDocx = await upload(user1Token, 'thermo.docx', docxBytes);
  const docx = await rDocx.json();
  assert.equal(rDocx.status, 201, JSON.stringify(docx));
  createdDocIds.push(docx.id);
  assert.equal(docx.unit_label, 'section');
  assert.equal(docx.page_count, 2);

  const docxDetails = await (await api(user1Token, `/documents/${docx.id}`)).json();
  assert.match(docxDetails.passages[0].content, /Thermodynamics/);
  assert.match(docxDetails.passages[0].content, /Enthalpy/);
  assert.match(docxDetails.passages[1].content, /Entropy/);

  const pptxBytes = await makePptx(
    ['Slide one covers kinematics.', 'Slide two covers momentum.'],
    textImage('Impulse equals change in momentum'),
  );
  const rPptx = await upload(user1Token, 'physics.pptx', pptxBytes);
  const pptx = await rPptx.json();
  assert.equal(rPptx.status, 201, JSON.stringify(pptx));
  createdDocIds.push(pptx.id);
  assert.equal(pptx.unit_label, 'slide');
  assert.equal(pptx.page_count, 2);

  const pptxDetails = await (await api(user1Token, `/documents/${pptx.id}`)).json();
  assert.match(pptxDetails.passages[0].content, /kinematics/);
  assert.match(pptxDetails.passages[1].content, /momentum/);
  assert.match(pptxDetails.passages[1].content, /Impulse/);

  const rTxt = await upload(user1Token, 'notes.txt', Buffer.from('Newton second law states F equals ma.'));
  const txt = await rTxt.json();
  assert.equal(rTxt.status, 201);
  createdDocIds.push(txt.id);
  assert.equal(txt.unit_label, 'section');

  const filtered = await (await api(user1Token, '/documents?type=pptx')).json();
  assert.ok(filtered.some((d) => d.id === pptx.id));
  assert.ok(!filtered.some((d) => d.id === docx.id));
});

test('ingests knowledge-base directory recursively, skips existing, handles failures, and cites slides', async () => {
  const sub = join(tempDir, 'physics');
  mkdirSync(sub, { recursive: true });
  writeFileSync(join(sub, `kb-optics-${stamp}.txt`), 'Snell law describes light refraction across media.');
  writeFileSync(join(tempDir, `kb-slides-${stamp}.pptx`), await makePptx(['Quantum mechanics wave function']));
  writeFileSync(join(tempDir, `kb-broken-${stamp}.pdf`), Buffer.from('%PDF-1.7 broken-content'));

  const docsService = app.get(DocumentsService);
  const first = await ingestDirectory(tempDir, db, docsService);
  assert.equal(first.added.length, 2);
  assert.equal(first.skipped.length, 0);
  assert.equal(first.failed.length, 1);
  assert.match(first.failed[0].file, /kb-broken/);

  // Track ingested IDs for cleanup and verify no partial row for broken PDF
  const ingestedRows = await db.query(
    `SELECT id, source_path FROM documents WHERE source_path = ANY($1)`,
    [first.added],
  );
  assert.equal(ingestedRows.length, 2);
  for (const row of ingestedRows) createdDocIds.push(row.id);

  // Audit log recorded cli-ingest with null actor_id
  const auditRows = await db.query(
    `SELECT actor_id, actor_username, action FROM audit_logs WHERE entity_type = 'document' AND entity_id = ANY($1)`,
    [ingestedRows.map((r) => r.id)],
  );
  assert.equal(auditRows.length, 2);
  assert.ok(auditRows.every((a) => a.actor_id === null && a.actor_username === 'cli-ingest' && a.action === 'create'));

  // Re-run skips the 2 already-ingested files and retries the failed one
  const second = await ingestDirectory(tempDir, db, docsService);
  assert.equal(second.added.length, 0);
  assert.equal(second.skipped.length, 2);
  assert.equal(second.failed.length, 1);

  // User2 has uploaded nothing, yet sees shared docs and gets citations with unit label
  const listUser2 = await (await api(user2Token, '/documents')).json();
  assert.ok(listUser2.some((d) => d.is_shared && d.filename.includes(`kb-slides-${stamp}.pptx`)));

  const chatRes = await api(user2Token, '/chat/stream', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: 'What is quantum mechanics wave function?' }),
  });
  assert.equal(chatRes.status, 200);
  const events = (await chatRes.text())
    .split('\n\n')
    .filter(Boolean)
    .map((block) => {
      const [event, data] = block.split('\n');
      return { event: event.slice('event: '.length), data: JSON.parse(data.slice('data: '.length)) };
    });
  const done = events.at(-1);
  assert.equal(done.event, 'done');
  assert.ok(done.data.citations.length >= 1);
  assert.ok(done.data.citations.some((c) => c.unit === 'slide' || c.unit === 'section'));
});

test('only admin can add, rename, or delete shared documents', async () => {
  // Regular user cannot upload shared=true
  const forbiddenUpload = await upload(user1Token, 'nope.txt', Buffer.from('Not allowed'), true);
  assert.equal(forbiddenUpload.status, 403);

  // Admin can upload shared=true
  const adminUpload = await upload(adminToken, 'shared-guide.txt', Buffer.from('Shared study guide content'), true);
  const sharedDoc = await adminUpload.json();
  assert.equal(adminUpload.status, 201, JSON.stringify(sharedDoc));
  assert.equal(sharedDoc.is_shared, true);
  createdDocIds.push(sharedDoc.id);

  // Regular user can read details, but cannot rename or delete
  assert.equal((await api(user1Token, `/documents/${sharedDoc.id}`)).status, 200);
  assert.equal(
    (await api(user1Token, `/documents/${sharedDoc.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename: 'hacked.txt' }),
    })).status,
    403,
  );
  assert.equal((await api(user1Token, `/documents/${sharedDoc.id}`, { method: 'DELETE' })).status, 403);

  // Admin can delete shared document and audit log records it
  assert.equal((await api(adminToken, `/documents/${sharedDoc.id}`, { method: 'DELETE' })).status, 200);
  const logs = await db.query(
    `SELECT action, actor_username FROM audit_logs WHERE entity_type = 'document' AND entity_id = $1 ORDER BY id`,
    [sharedDoc.id],
  );
  assert.deepEqual(logs.map((l) => l.action), ['create', 'delete']);
  assert.ok(logs.every((l) => l.actor_username === names[0]));
});

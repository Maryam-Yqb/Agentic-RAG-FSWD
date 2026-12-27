// Loads shared knowledge base files from server/knowledge-base/ into PostgreSQL.
import 'dotenv/config';
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { extname, join, relative } from 'node:path';
import { DataSource, IsNull, Not } from 'typeorm';
import { AppModule } from '../app.module';
import { DocumentsService } from '../documents/documents.service';
import { Document } from './entities';

const SUPPORTED_EXTENSIONS = new Set(['.pdf', '.docx', '.pptx', '.txt', '.png', '.jpg', '.jpeg']);

function walkFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else if (entry.isFile() && SUPPORTED_EXTENSIONS.has(extname(entry.name).toLowerCase())) {
      results.push(full);
    }
  }
  return results.sort();
}

export type IngestSummary = {
  added: string[];
  skipped: string[];
  failed: { file: string; error: string }[];
};

export async function ingestDirectory(
  kbDir: string,
  db: DataSource,
  documents: DocumentsService,
): Promise<IngestSummary> {
  const files = walkFiles(kbDir);
  const existing = await db.getRepository(Document).find({
    select: ['sourcePath'],
    where: { sourcePath: Not(IsNull()) },
  });
  const seen = new Set(existing.map((d) => d.sourcePath!));

  const summary: IngestSummary = { added: [], skipped: [], failed: [] };

  for (const fullPath of files) {
    const relPath = relative(kbDir, fullPath).replace(/\\/g, '/');
    if (seen.has(relPath)) {
      summary.skipped.push(relPath);
      continue;
    }

    try {
      const data = readFileSync(fullPath);
      await documents.ingestSharedFile(relPath, relPath, data);
      seen.add(relPath);
      summary.added.push(relPath);
      console.log(`added: ${relPath}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      summary.failed.push({ file: relPath, error: message });
      console.error(`failed: ${relPath} (${message})`);
    }
  }

  return summary;
}

async function main() {
  const kbDir = process.env.KNOWLEDGE_BASE_DIR || join(__dirname, '../../knowledge-base');
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
  try {
    const db = app.get(DataSource);
    const documents = app.get(DocumentsService);
    const summary = await ingestDirectory(kbDir, db, documents);

    console.log('\nIngest summary:');
    console.log(`  Added:   ${summary.added.length}`);
    console.log(`  Skipped: ${summary.skipped.length}`);
    console.log(`  Failed:  ${summary.failed.length}`);
    if (summary.failed.length > 0) {
      console.log('  Failed files:');
      for (const f of summary.failed) console.log(`    - ${f.file}: ${f.error}`);
    }
  } finally {
    await app.close();
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}

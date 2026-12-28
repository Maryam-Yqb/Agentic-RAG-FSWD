import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsWhere, ILike, In, Like, Repository } from 'typeorm';
import { AuditActor, AuditService } from '../audit/audit.service';
import { AuthUser } from '../auth/auth-user';
import { Chunk, Document, Role } from '../database/entities';
import { chunkText } from './chunk';
import { EmbeddingService } from './embedding.service';
import {
  detectFileType,
  DOCX_MIME,
  ExtractionService,
  MAX_PAGES,
  OcrLanguage,
  PPTX_MIME,
} from './extraction.service';

const EMBED_BATCH_SIZE = 64;
const MAX_STORED_BYTES = 20 * 1024 * 1024;
const MAX_PENDING_JOBS = 10;

type UploadOptions = { isShared?: boolean; language?: OcrLanguage; sourceUrl?: string };

const toDocument = (d: Document, viewerId?: number | null) => ({
  is_mine: viewerId != null && d.userId === viewerId,
  id: d.id,
  filename: d.filename,
  mime_type: d.mimeType,
  page_count: d.pageCount,
  is_shared: d.isShared,
  source_url: d.sourceUrl,
  unit_label: d.unitLabel,
  created_at: d.createdAt,
});

export type DocumentTypeFilter = 'pdf' | 'image' | 'docx' | 'pptx' | 'txt';

@Injectable()
export class DocumentsService {
  private queue: Promise<unknown> = Promise.resolve();
  private readonly logger = new Logger(DocumentsService.name);

  constructor(
    @InjectRepository(Document) private readonly documents: Repository<Document>,
    private readonly audit: AuditService,
    private readonly extraction: ExtractionService,
    private readonly embeddings: EmbeddingService,
  ) {}

  /** OCR and embedding are memory-hungry, so uploads are processed one at a time. */
  upload(user: AuthUser, filename: string, data: Buffer, options: UploadOptions = {}) {
    this.assertMayShare(user, options.isShared);
    return this.enqueue(() => this.ingestUpload(user, filename, data, options));
  }

  /** Accepts the file at once and reads it in the background. */
  async queueUpload(user: AuthUser, filename: string, data: Buffer, options: UploadOptions = {}) {
    this.assertMayShare(user, options.isShared);
    const [{ pending }] = await this.documents.query(
      `SELECT count(*)::int AS pending FROM upload_jobs WHERE user_id = $1 AND status IN ('queued', 'processing')`,
      [user.id],
    );
    if (pending >= MAX_PENDING_JOBS) {
      throw new BadRequestException(`Wait for your ${MAX_PENDING_JOBS} queued files to finish first`);
    }
    const [{ id }] = await this.documents.query(
      `INSERT INTO upload_jobs (user_id, filename) VALUES ($1, $2) RETURNING id`,
      [user.id, filename],
    );
    const set = (status: string, error: string | null, documentId: number | null) =>
      this.documents.query(`UPDATE upload_jobs SET status = $1, error = $2, document_id = $3 WHERE id = $4`, [
        status,
        error,
        documentId,
        id,
      ]);
    void this.enqueue(async () => {
      await set('processing', null, null);
      const document = await this.ingestUpload(user, filename, data, options);
      await set('done', null, document.id);
    }).catch(async (error) => {
      const message = error instanceof BadRequestException ? error.message : 'Something went wrong';
      if (!(error instanceof BadRequestException)) this.logger.error(error);
      await set('failed', message, null).catch((e) => this.logger.error(e));
    });
    return { id, filename, status: 'queued' };
  }

  listJobs(userId: number) {
    return this.documents.query(
      `SELECT id, filename, status, error, document_id, created_at
       FROM upload_jobs WHERE user_id = $1 ORDER BY id DESC LIMIT 20`,
      [userId],
    );
  }

  /** Jobs live in memory, so a restart loses them; say so instead of leaving them waiting. */
  async failInterruptedJobs() {
    await this.documents.query(
      `UPDATE upload_jobs SET status = 'failed', error = 'The server restarted. Upload the file again.'
       WHERE status IN ('queued', 'processing')`,
    );
  }

  async file(userId: number, id: number) {
    const document = await this.getReadable(userId, id);
    const [row] = await this.documents.query(`SELECT data FROM document_files WHERE document_id = $1`, [id]);
    if (!row) throw new NotFoundException('The original file was not kept for this document');
    return { filename: document.filename, mimeType: document.mimeType, data: row.data as Buffer };
  }

  private assertMayShare(user: AuthUser, isShared?: boolean) {
    if (isShared && user.role !== Role.Admin) {
      throw new ForbiddenException('Only admins can add shared documents');
    }
  }

  private enqueue<T>(task: () => Promise<T>) {
    const result = this.queue.then(task);
    this.queue = result.catch(() => {});
    return result;
  }

  private ingestUpload(user: AuthUser, filename: string, data: Buffer, options: UploadOptions) {
    return this.ingest(user, filename, data, {
      ...options,
      userId: user.id,
      isShared: Boolean(options.isShared),
      maxPages: MAX_PAGES,
    });
  }

  /** Used by `npm run ingest` for shared knowledge base files without page/size limits. */
  ingestSharedFile(filename: string, sourcePath: string, data: Buffer) {
    const actor: AuditActor = { id: null, username: 'cli-ingest' };
    return this.ingest(actor, filename, data, {
      userId: null,
      isShared: true,
      sourcePath,
      maxPages: Infinity,
    });
  }

  private async ingest(
    actor: AuditActor,
    filename: string,
    data: Buffer,
    options: {
      userId: number | null;
      isShared: boolean;
      sourcePath?: string;
      sourceUrl?: string;
      language?: OcrLanguage;
      maxPages: number;
    },
  ) {
    const mimeType = await detectFileType(data, filename);
    if (!mimeType) {
      throw new BadRequestException('Only PDF, DOCX, PPTX, TXT, PNG and JPEG files are supported');
    }

    const { units, unitLabel } = await this.extraction.extract(data, mimeType, {
      maxPages: options.maxPages,
      language: options.language,
    });
    const chunks = units.flatMap((text, i) => chunkText(text).map((content) => ({ page: i + 1, content })));
    if (!chunks.length) throw new BadRequestException('No readable text found in this file');

    const vectors: number[][] = [];
    for (let i = 0; i < chunks.length; i += EMBED_BATCH_SIZE) {
      const batch = chunks.slice(i, i + EMBED_BATCH_SIZE).map((c) => c.content);
      vectors.push(...(await this.embeddings.embed(batch)));
    }

    // one transaction: a failure never leaves a half-indexed or unlogged document
    const document = await this.documents.manager.transaction(async (manager) => {
      const created = await manager.save(
        manager.create(Document, {
          userId: options.userId,
          isShared: options.isShared,
          sourcePath: options.sourcePath ?? null,
          sourceUrl: options.sourceUrl ?? null,
          unitLabel,
          filename,
          mimeType,
          pageCount: units.length,
        }),
      );
      for (const [i, chunk] of chunks.entries()) {
        await manager.query(
          `INSERT INTO chunks (document_id, page, content, embedding) VALUES ($1, $2, $3, $4::vector)`,
          [created.id, chunk.page, chunk.content, JSON.stringify(vectors[i])],
        );
      }
      if (data.length <= MAX_STORED_BYTES) {
        await manager.query(`INSERT INTO document_files (document_id, data) VALUES ($1, $2)`, [created.id, data]);
      }
      await this.audit.record(manager, actor, {
        action: 'create',
        entityType: 'document',
        entityId: created.id,
        details: options.isShared ? `[shared] ${filename}` : filename,
      });
      return created;
    });
    return toDocument(document, options.userId);
  }

  async list(userId: number, { search, type }: { search?: string; type?: DocumentTypeFilter } = {}) {
    const base: FindOptionsWhere<Document> = {};
    // % and _ typed by the user are matched literally
    if (search) base.filename = ILike(`%${search.replace(/[\\%_]/g, '\\$&')}%`);
    if (type === 'pdf') base.mimeType = 'application/pdf';
    else if (type === 'image') base.mimeType = Like('image/%');
    else if (type === 'docx') base.mimeType = DOCX_MIME;
    else if (type === 'pptx') base.mimeType = PPTX_MIME;
    else if (type === 'txt') base.mimeType = 'text/plain';

    const inClass: { id: number }[] = await this.documents.query('SELECT class_document_ids($1) AS id', [userId]);
    const rows = await this.documents.find({
      where: [
        { ...base, userId, isShared: false },
        { ...base, isShared: true },
        { ...base, id: In(inClass.map((r) => r.id)) },
      ],
      order: { isShared: 'DESC', id: 'DESC' },
    });
    return rows.map((d) => toDocument(d, userId));
  }

  /** The document with the text that was indexed from it, in reading order. */
  async details(userId: number, id: number) {
    const document = await this.getReadable(userId, id);
    const chunks = await this.documents.manager.find(Chunk, { where: { documentId: id }, order: { id: 'ASC' } });
    const [{ exists }] = await this.documents.query(
      `SELECT EXISTS (SELECT 1 FROM document_files WHERE document_id = $1) AS exists`,
      [id],
    );
    return { ...toDocument(document, userId), has_file: exists, passages: chunks.map((c) => ({ id: c.id, page: c.page, content: c.content })) };
  }

  private async getReadable(userId: number, id: number) {
    const document = await this.documents.findOneBy({ id });
    if (!document) throw new NotFoundException('Document not found');
    if (!document.isShared && document.userId !== userId) {
      const [{ allowed }] = await this.documents.query(
        'SELECT $2::int IN (SELECT class_document_ids($1)) AS allowed',
        [userId, id],
      );
      if (allowed) return document;
      throw new ForbiddenException('This document belongs to someone else');
    }
    return document;
  }

  private async getEditable(user: AuthUser, id: number) {
    const document = await this.documents.findOneBy({ id });
    if (!document) throw new NotFoundException('Document not found');
    if (document.isShared) {
      if (user.role !== Role.Admin) {
        throw new ForbiddenException('Only admins can modify shared documents');
      }
      return document;
    }
    if (document.userId !== user.id) throw new ForbiddenException('This document belongs to someone else');
    return document;
  }

  async rename(user: AuthUser, id: number, filename: string) {
    const document = await this.getEditable(user, id);
    const details = `${document.filename} -> ${filename}`;
    document.filename = filename;
    return this.documents.manager.transaction(async (manager) => {
      await manager.save(document);
      await this.audit.record(manager, user, { action: 'update', entityType: 'document', entityId: id, details });
      return toDocument(document, user.id);
    });
  }

  async remove(user: AuthUser, id: number) {
    const { filename, isShared } = await this.getEditable(user, id);
    await this.documents.manager.transaction(async (manager) => {
      const { affected } = await manager.delete(Document, { id });
      if (!affected) throw new NotFoundException('Document not found');
      await this.audit.record(manager, user, {
        action: 'delete',
        entityType: 'document',
        entityId: id,
        details: isShared ? `[shared] ${filename}` : filename,
      });
    });
    return { ok: true };
  }
}

import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsWhere, ILike, Like, Repository } from 'typeorm';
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
  PPTX_MIME,
} from './extraction.service';

const EMBED_BATCH_SIZE = 64;

const toDocument = (d: Document) => ({
  id: d.id,
  filename: d.filename,
  mime_type: d.mimeType,
  page_count: d.pageCount,
  is_shared: d.isShared,
  unit_label: d.unitLabel,
  created_at: d.createdAt,
});

export type DocumentTypeFilter = 'pdf' | 'image' | 'docx' | 'pptx' | 'txt';

@Injectable()
export class DocumentsService {
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    @InjectRepository(Document) private readonly documents: Repository<Document>,
    private readonly audit: AuditService,
    private readonly extraction: ExtractionService,
    private readonly embeddings: EmbeddingService,
  ) {}

  /** OCR and embedding are memory-hungry, so uploads are processed one at a time. */
  upload(user: AuthUser, filename: string, data: Buffer, options: { isShared?: boolean } = {}) {
    const isShared = Boolean(options.isShared);
    if (isShared && user.role !== Role.Admin) {
      throw new ForbiddenException('Only admins can add shared documents');
    }
    const result = this.queue.then(() =>
      this.ingest(user, filename, data, { userId: user.id, isShared, maxPages: MAX_PAGES }),
    );
    this.queue = result.catch(() => {});
    return result;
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
    options: { userId: number | null; isShared: boolean; sourcePath?: string; maxPages: number },
  ) {
    const mimeType = await detectFileType(data, filename);
    if (!mimeType) {
      throw new BadRequestException('Only PDF, DOCX, PPTX, TXT, PNG and JPEG files are supported');
    }

    const { units, unitLabel } = await this.extraction.extract(data, mimeType, { maxPages: options.maxPages });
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
      await this.audit.record(manager, actor, {
        action: 'create',
        entityType: 'document',
        entityId: created.id,
        details: options.isShared ? `[shared] ${filename}` : filename,
      });
      return created;
    });
    return toDocument(document);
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

    const rows = await this.documents.find({
      where: [
        { ...base, userId, isShared: false },
        { ...base, isShared: true },
      ],
      order: { isShared: 'DESC', id: 'DESC' },
    });
    return rows.map(toDocument);
  }

  /** The document with the text that was indexed from it, in reading order. */
  async details(userId: number, id: number) {
    const document = await this.getReadable(userId, id);
    const chunks = await this.documents.manager.find(Chunk, { where: { documentId: id }, order: { id: 'ASC' } });
    return { ...toDocument(document), passages: chunks.map((c) => ({ id: c.id, page: c.page, content: c.content })) };
  }

  private async getReadable(userId: number, id: number) {
    const document = await this.documents.findOneBy({ id });
    if (!document) throw new NotFoundException('Document not found');
    if (!document.isShared && document.userId !== userId) {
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
      return toDocument(document);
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

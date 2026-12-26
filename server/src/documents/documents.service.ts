import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsWhere, ILike, Like, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { AuthUser } from '../auth/auth-user';
import { Chunk, Document } from '../database/entities';
import { chunkText } from './chunk';
import { EmbeddingService } from './embedding.service';
import { detectFileType, ExtractionService } from './extraction.service';

const toDocument = (d: Document) => ({
  id: d.id,
  filename: d.filename,
  mime_type: d.mimeType,
  page_count: d.pageCount,
  created_at: d.createdAt,
});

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
  upload(user: AuthUser, filename: string, data: Buffer) {
    const result = this.queue.then(() => this.ingest(user, filename, data));
    this.queue = result.catch(() => {});
    return result;
  }

  private async ingest(user: AuthUser, filename: string, data: Buffer) {
    const mimeType = detectFileType(data);
    if (!mimeType) throw new BadRequestException('Only PDF, PNG and JPEG files are supported');

    const pages = await this.extraction.extract(data, mimeType);
    const chunks = pages.flatMap((text, i) => chunkText(text).map((content) => ({ page: i + 1, content })));
    if (!chunks.length) throw new BadRequestException('No readable text found in this file');

    const vectors = await this.embeddings.embed(chunks.map((c) => c.content));

    // one transaction: a failure never leaves a half-indexed or unlogged document
    const document = await this.documents.manager.transaction(async (manager) => {
      const created = await manager.save(
        manager.create(Document, { userId: user.id, filename, mimeType, pageCount: pages.length }),
      );
      for (const [i, chunk] of chunks.entries()) {
        await manager.query(
          `INSERT INTO chunks (document_id, page, content, embedding) VALUES ($1, $2, $3, $4::vector)`,
          [created.id, chunk.page, chunk.content, JSON.stringify(vectors[i])],
        );
      }
      await this.audit.record(manager, user, {
        action: 'create',
        entityType: 'document',
        entityId: created.id,
        details: filename,
      });
      return created;
    });
    return toDocument(document);
  }

  async list(userId: number, { search, type }: { search?: string; type?: 'pdf' | 'image' } = {}) {
    const where: FindOptionsWhere<Document> = { userId };
    // % and _ typed by the user are matched literally
    if (search) where.filename = ILike(`%${search.replace(/[\\%_]/g, '\\$&')}%`);
    if (type) where.mimeType = type === 'pdf' ? 'application/pdf' : Like('image/%');
    const rows = await this.documents.find({ where, order: { id: 'DESC' } });
    return rows.map(toDocument);
  }

  /** The document with the text that was indexed from it, in reading order. */
  async details(userId: number, id: number) {
    const document = await this.getOwned(userId, id);
    const chunks = await this.documents.manager.find(Chunk, { where: { documentId: id }, order: { id: 'ASC' } });
    return { ...toDocument(document), passages: chunks.map((c) => ({ id: c.id, page: c.page, content: c.content })) };
  }

  private async getOwned(userId: number, id: number) {
    const document = await this.documents.findOneBy({ id });
    if (!document) throw new NotFoundException('Document not found');
    if (document.userId !== userId) throw new ForbiddenException('This document belongs to someone else');
    return document;
  }

  async rename(user: AuthUser, id: number, filename: string) {
    const document = await this.getOwned(user.id, id);
    const details = `${document.filename} -> ${filename}`;
    document.filename = filename;
    return this.documents.manager.transaction(async (manager) => {
      await manager.save(document);
      await this.audit.record(manager, user, { action: 'update', entityType: 'document', entityId: id, details });
      return toDocument(document);
    });
  }

  async remove(user: AuthUser, id: number) {
    const { filename } = await this.getOwned(user.id, id);
    await this.documents.manager.transaction(async (manager) => {
      const { affected } = await manager.delete(Document, { id });
      if (!affected) throw new NotFoundException('Document not found');
      await this.audit.record(manager, user, { action: 'delete', entityType: 'document', entityId: id, details: filename });
    });
    return { ok: true };
  }
}

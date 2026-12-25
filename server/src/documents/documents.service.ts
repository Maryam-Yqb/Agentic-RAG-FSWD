import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Document } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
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
    private readonly prisma: PrismaService,
    private readonly extraction: ExtractionService,
    private readonly embeddings: EmbeddingService,
  ) {}

  /** OCR and embedding are memory-hungry, so uploads are processed one at a time. */
  upload(userId: number, filename: string, data: Buffer) {
    const result = this.queue.then(() => this.ingest(userId, filename, data));
    this.queue = result.catch(() => {});
    return result;
  }

  private async ingest(userId: number, filename: string, data: Buffer) {
    const mimeType = detectFileType(data);
    if (!mimeType) throw new BadRequestException('Only PDF, PNG and JPEG files are supported');

    const pages = await this.extraction.extract(data, mimeType);
    const chunks = pages.flatMap((text, i) => chunkText(text).map((content) => ({ page: i + 1, content })));
    if (!chunks.length) throw new BadRequestException('No readable text found in this file');

    const vectors = await this.embeddings.embed(chunks.map((c) => c.content));

    // one transaction, so a failure never leaves a half-indexed document
    const document = await this.prisma.$transaction(
      async (tx) => {
        const created = await tx.document.create({
          data: { userId, filename, mimeType, pageCount: pages.length },
        });
        for (const [i, chunk] of chunks.entries()) {
          await tx.$executeRaw`
            INSERT INTO chunks (document_id, page, content, embedding)
            VALUES (${created.id}, ${chunk.page}, ${chunk.content}, ${JSON.stringify(vectors[i])}::vector)`;
        }
        return created;
      },
      { timeout: 60_000 },
    );
    return toDocument(document);
  }

  async list(userId: number) {
    const rows = await this.prisma.document.findMany({ where: { userId }, orderBy: { id: 'desc' } });
    return rows.map(toDocument);
  }

  async remove(userId: number, id: number) {
    const { count } = await this.prisma.document.deleteMany({ where: { id, userId } });
    if (!count) throw new NotFoundException('Document not found');
    return { ok: true };
  }
}

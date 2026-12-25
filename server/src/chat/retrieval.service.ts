import { Injectable } from '@nestjs/common';
import { EmbeddingService } from '../documents/embedding.service';
import { PrismaService } from '../prisma/prisma.service';

export type Passage = {
  id: number;
  document_id: number;
  filename: string;
  mime_type: string;
  page: number;
  content: string;
};

const CANDIDATES = 8;
const TOP_N = 6;
const RRF_K = 60;

/** Reciprocal Rank Fusion: merges rankings whose scores are not comparable. */
export function fuse(rankings: Passage[][], limit = TOP_N): Passage[] {
  const scored = new Map<number, { passage: Passage; score: number }>();
  for (const ranking of rankings) {
    ranking.forEach((passage, rank) => {
      const entry = scored.get(passage.id) ?? { passage, score: 0 };
      entry.score += 1 / (RRF_K + rank + 1);
      scored.set(passage.id, entry);
    });
  }
  return [...scored.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => entry.passage);
}

/** Hybrid search. Both queries are restricted to the asking user's documents. */
@Injectable()
export class RetrievalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly embeddings: EmbeddingService,
  ) {}

  async hasDocuments(userId: number) {
    return (await this.prisma.document.count({ where: { userId } })) > 0;
  }

  async search(userId: number, query: string): Promise<Passage[]> {
    const [vector] = await this.embeddings.embed([query]);
    const embedding = JSON.stringify(vector);

    const byMeaning = this.prisma.$queryRaw<Passage[]>`
      SELECT c.id, c.document_id, d.filename, d.mime_type, c.page, c.content
      FROM chunks c JOIN documents d ON d.id = c.document_id
      WHERE d.user_id = ${userId}
      ORDER BY c.embedding <=> ${embedding}::vector
      LIMIT ${CANDIDATES}`;

    // match any of the words (not all), then let the rank sort them
    const byKeyword = this.prisma.$queryRaw<Passage[]>`
      SELECT c.id, c.document_id, d.filename, d.mime_type, c.page, c.content
      FROM chunks c
      JOIN documents d ON d.id = c.document_id,
      LATERAL (SELECT replace(plainto_tsquery('english', ${query})::text, '&', '|')::tsquery AS q) k
      WHERE d.user_id = ${userId} AND c.search @@ k.q
      ORDER BY ts_rank_cd(c.search, k.q) DESC
      LIMIT ${CANDIDATES}`;

    return fuse(await Promise.all([byMeaning, byKeyword]));
  }
}

import { Injectable } from '@nestjs/common';
import { EmbeddingService } from '../documents/embedding.service';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Document } from '../database/entities';
import type { UnitLabel } from '../documents/extraction.service';

export type Passage = {
  id: number;
  document_id: number;
  filename: string;
  mime_type: string;
  unit_label: UnitLabel;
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

/** Hybrid search across the asking user's private documents and the shared knowledge base. */
@Injectable()
export class RetrievalService {
  constructor(
    @InjectRepository(Document) private readonly documents: Repository<Document>,
    private readonly embeddings: EmbeddingService,
  ) {}

  async hasDocuments(userId: number) {
    return this.documents.exists({ where: [{ userId }, { isShared: true }] });
  }

  async search(userId: number, query: string): Promise<Passage[]> {
    const [vector] = await this.embeddings.embed([query]);
    const embedding = JSON.stringify(vector);

    // raw SQL: TypeORM's query builder has no pgvector or full-text operators
    const select = `SELECT c.id, c.document_id, d.filename, d.mime_type, d.unit_label, c.page, c.content
      FROM chunks c JOIN documents d ON d.id = c.document_id`;

    const byMeaning = this.documents.query(
      `${select}
       WHERE (d.user_id = $1 OR d.is_shared = true)
       ORDER BY c.embedding <=> $2::vector
       LIMIT ${CANDIDATES}`,
      [userId, embedding],
    ) as Promise<Passage[]>;

    // match any of the words (not all), then let the rank sort them
    const byKeyword = this.documents.query(
      `${select},
       LATERAL (SELECT replace(plainto_tsquery('english', $2)::text, '&', '|')::tsquery AS q) k
       WHERE (d.user_id = $1 OR d.is_shared = true) AND c.search @@ k.q
       ORDER BY ts_rank_cd(c.search, k.q) DESC
       LIMIT ${CANDIDATES}`,
      [userId, query],
    ) as Promise<Passage[]>;

    return fuse(await Promise.all([byMeaning, byKeyword]));
  }
}

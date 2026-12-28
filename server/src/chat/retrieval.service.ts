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

const CANDIDATES = 16;
const FUSED_CANDIDATES = 12;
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

/** Fast lexical+position reranker boosting exact query-term coverage and phrase matches on top of RRF order. */
export function rerank(query: string, passages: Passage[], limit = TOP_N): Passage[] {
  if (passages.length <= 1) return passages.slice(0, limit);

  const rawTerms = query.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  const longTerms = rawTerms.filter((t) => t.length >= 2);
  const terms = [...new Set(longTerms.length ? longTerms : rawTerms)];
  if (!terms.length) return passages.slice(0, limit);

  const normalizedQuery = terms.join(' ');
  const bigrams = terms.length >= 2 ? terms.slice(0, -1).map((t, i) => `${t} ${terms[i + 1]}`) : [];

  return passages
    .map((passage, idx) => {
      const content = passage.content.toLowerCase();
      let matched = 0;
      let earliestPos = content.length;

      for (const term of terms) {
        const pos = content.indexOf(term);
        if (pos !== -1) {
          matched++;
          if (pos < earliestPos) earliestPos = pos;
        }
      }

      const coverage = matched / terms.length;
      const exactPhrase = terms.length >= 2 && content.includes(normalizedQuery) ? 0.5 : 0;
      const bigramHits = bigrams.filter((bg) => content.includes(bg)).length;
      const bigramScore = bigrams.length ? (bigramHits / bigrams.length) * 0.25 : 0;
      const positionBonus = matched > 0 ? Math.max(0, 1 - earliestPos / Math.max(content.length, 1)) * 0.1 : 0;
      const rrfBase = 1 / (1 + idx);

      return {
        passage,
        idx,
        score: rrfBase + coverage * 0.6 + exactPhrase + bigramScore + positionBonus,
      };
    })
    .sort((a, b) => b.score - a.score || a.idx - b.idx)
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

  async hasDocuments(userId: number, documentIds?: number[]) {
    if (documentIds?.length) {
      const rows = (await this.documents.query(
        'SELECT EXISTS(SELECT 1 FROM documents WHERE (user_id = $1 OR is_shared = true OR id IN (SELECT class_document_ids($1))) AND id = ANY($2)) AS exists',
        [userId, documentIds],
      )) as Array<{ exists: boolean }>;
      return Boolean(rows[0]?.exists);
    }
    const rows = (await this.documents.query(
      'SELECT EXISTS(SELECT 1 FROM documents WHERE user_id = $1 OR is_shared = true OR id IN (SELECT class_document_ids($1))) AS exists',
      [userId],
    )) as Array<{ exists: boolean }>;
    return Boolean(rows[0]?.exists);
  }

  async search(
    userId: number,
    query: string,
    documentIds?: number[],
    onStep?: (step: string) => void,
  ): Promise<Passage[]> {
    const [vector] = await this.embeddings.embed([query]);
    const embedding = JSON.stringify(vector);

    // raw SQL: TypeORM's query builder has no pgvector or full-text operators
    const select = `SELECT c.id, c.document_id, d.filename, d.mime_type, d.unit_label, c.page, c.content
      FROM chunks c JOIN documents d ON d.id = c.document_id`;
    const scopeFilter = documentIds?.length ? ' AND d.id = ANY($3)' : '';
    const semanticParams = documentIds?.length ? [userId, embedding, documentIds] : [userId, embedding];
    const keywordParams = documentIds?.length ? [userId, query, documentIds] : [userId, query];

    const byMeaning = this.documents.query(
      `${select}
       WHERE (d.user_id = $1 OR d.is_shared = true OR d.id IN (SELECT class_document_ids($1)))${scopeFilter}
       ORDER BY c.embedding <=> $2::vector
       LIMIT ${CANDIDATES}`,
      semanticParams,
    ) as Promise<Passage[]>;

    // match any of the words (not all), then let the rank sort them
    const byKeyword = this.documents.query(
      `${select},
       LATERAL (SELECT replace(plainto_tsquery('english', $2)::text, '&', '|')::tsquery AS q) k
       WHERE (d.user_id = $1 OR d.is_shared = true OR d.id IN (SELECT class_document_ids($1)))${scopeFilter} AND c.search @@ k.q
       ORDER BY ts_rank_cd(c.search, k.q) DESC
       LIMIT ${CANDIDATES}`,
      keywordParams,
    ) as Promise<Passage[]>;

    const fused = fuse(await Promise.all([byMeaning, byKeyword]), FUSED_CANDIDATES);
    onStep?.('reranking');
    return rerank(query, fused, TOP_N);
  }
}

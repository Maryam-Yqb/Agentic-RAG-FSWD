import type { Passage } from './retrieval.service';

export type Citation = {
  index: number;
  document_id: number;
  source: string;
  page: number;
  doc_type: 'pdf' | 'image';
  text: string;
};

/**
 * Lists the passages the answer refers to, keeping the numbers used in the
 * prompt. If the answer names none, lists everything it was given.
 */
export function buildCitations(passages: Passage[], answer: string): Citation[] {
  const used = new Set<number>();
  // matches [Source 1], [Source 1, 2] and [Source 1, Source 2]
  for (const [, inside] of answer.matchAll(/\[(Source[^\]]*)\]/gi)) {
    for (const n of inside.match(/\d+/g) ?? []) used.add(Number(n));
  }
  const all = passages.map((p, i) => ({
    index: i + 1,
    document_id: p.document_id,
    source: p.filename,
    page: p.page,
    doc_type: p.mime_type === 'application/pdf' ? ('pdf' as const) : ('image' as const),
    text: p.content,
  }));
  const cited = all.filter((c) => used.has(c.index));
  return cited.length ? cited : all;
}

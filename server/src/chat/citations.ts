import { DOCX_MIME, PPTX_MIME, UnitLabel } from '../documents/extraction.service';
import type { Passage } from './retrieval.service';

export type DocType = 'pdf' | 'image' | 'docx' | 'pptx' | 'txt';

export type Citation = {
  index: number;
  document_id: number;
  source: string;
  page: number;
  unit: UnitLabel;
  doc_type: DocType;
  text: string;
};

function toDocType(mimeType: string): DocType {
  if (mimeType === 'application/pdf') return 'pdf';
  if (mimeType === DOCX_MIME) return 'docx';
  if (mimeType === PPTX_MIME) return 'pptx';
  if (mimeType === 'text/plain') return 'txt';
  return 'image';
}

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
    unit: p.unit_label ?? 'page',
    doc_type: toDocType(p.mime_type),
    text: p.content,
  }));
  const cited = all.filter((c) => used.has(c.index));
  return cited.length ? cited : all;
}

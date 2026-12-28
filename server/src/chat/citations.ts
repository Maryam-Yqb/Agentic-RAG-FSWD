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

const SOURCE_MARKER_RE = /(?:\[|【)\s*Source\s*([^\]】]+)(?:\]|】)/gi;
const NOT_FOUND_RE =
  /couldn't find|could not find|no relevant information|not (?:mentioned|found|covered|present|stated) in (?:the|your) (?:provided )?(?:documents|sources)/i;

function mergePassages(entries: { passage: Passage }[]): Citation[] {
  const grouped = new Map<string, { citation: Citation; excerpts: string[] }>();
  for (const { passage } of entries) {
    const key = `${passage.document_id}:${passage.page}`;
    const existing = grouped.get(key);
    if (existing) {
      if (passage.content && !existing.excerpts.includes(passage.content)) {
        existing.excerpts.push(passage.content);
        existing.citation.text = existing.excerpts.join('\n\n---\n\n');
      }
    } else {
      const citation: Citation = {
        index: grouped.size + 1,
        document_id: passage.document_id,
        source: passage.filename,
        page: passage.page,
        unit: passage.unit_label ?? 'page',
        doc_type: toDocType(passage.mime_type),
        text: passage.content,
      };
      grouped.set(key, { citation, excerpts: passage.content ? [passage.content] : [] });
    }
  }
  return Array.from(grouped.values()).map((v) => v.citation);
}

/**
 * Extracts only the passages actually cited in the answer (supporting both
 * `[Source N]` and `【Source N】`), merges duplicates sharing `(document_id, page)`
 * while preserving all cited excerpts, renumbers sequentially from 1, and
 * rewrites the answer's inline markers to match.
 *
 * If the answer states the information was not found, returns no citations.
 * If a grounded answer found the answer without inline markers, falls back to
 * all retrieved passages (merged & numbered from 1) so a found answer never
 * shows zero sources.
 */
export function buildCitations(passages: Passage[], answer: string): { text: string; citations: Citation[] } {
  if (!passages.length) return { text: answer, citations: [] };

  const orderedCitedIndices: number[] = [];
  const seenOld = new Set<number>();

  for (const [, inside] of answer.matchAll(SOURCE_MARKER_RE)) {
    for (const n of inside.match(/\d+/g) ?? []) {
      const idx = Number(n);
      if (idx >= 1 && idx <= passages.length && !seenOld.has(idx)) {
        seenOld.add(idx);
        orderedCitedIndices.push(idx);
      }
    }
  }

  if (orderedCitedIndices.length === 0) {
    if (NOT_FOUND_RE.test(answer)) {
      return { text: answer, citations: [] };
    }
    return { text: answer, citations: mergePassages(passages.map((passage) => ({ passage }))) };
  }

  const citations = mergePassages(orderedCitedIndices.map((idx) => ({ passage: passages[idx - 1] })));
  const keyToNewIndex = new Map<string, number>();
  for (const c of citations) {
    keyToNewIndex.set(`${c.document_id}:${c.page}`, c.index);
  }

  const oldToNew = new Map<number, number>();
  for (const oldIdx of orderedCitedIndices) {
    const p = passages[oldIdx - 1];
    const mapped = keyToNewIndex.get(`${p.document_id}:${p.page}`);
    if (mapped) oldToNew.set(oldIdx, mapped);
  }

  const rewritten = answer.replace(SOURCE_MARKER_RE, (full, inside: string) => {
    const nums = (inside.match(/\d+/g) ?? [])
      .map((n) => oldToNew.get(Number(n)))
      .filter((n): n is number => n !== undefined);
    if (!nums.length) return full;
    const uniqueNums = [...new Set(nums)];
    return uniqueNums.map((n) => `[Source ${n}]`).join(' ');
  });

  return { text: rewritten, citations };
}

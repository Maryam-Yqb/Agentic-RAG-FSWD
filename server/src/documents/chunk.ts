const CHUNK_SIZE = 800;
const CHUNK_OVERLAP = 120;

/** Splits one page's text into overlapping chunks, breaking between words where possible. */
export function chunkText(text: string): string[] {
  const clean = text.replace(/\0/g, '').replace(/\s+/g, ' ').trim();
  const chunks: string[] = [];
  let start = 0;
  while (start < clean.length) {
    let end = Math.min(start + CHUNK_SIZE, clean.length);
    if (end < clean.length) {
      const space = clean.lastIndexOf(' ', end);
      if (space > start + CHUNK_SIZE / 2) end = space;
    }
    chunks.push(clean.slice(start, end).trim());
    if (end === clean.length) break;
    start = end - CHUNK_OVERLAP;
  }
  return chunks.filter(Boolean);
}

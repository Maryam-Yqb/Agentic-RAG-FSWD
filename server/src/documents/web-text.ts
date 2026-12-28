const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

const decode = (text: string) =>
  text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
    if (code[0] !== '#') return ENTITIES[code.toLowerCase()] ?? whole;
    const n = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : Number(code.slice(1));
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : whole;
  });

/** The readable text of a page, one paragraph per line, without scripts and menus. */
export function htmlToText(html: string) {
  const title = decode(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? '').replace(/\s+/g, ' ').trim();
  const main = /<(article|main)\b[^>]*>([\s\S]*)<\/\1>/i.exec(html)?.[2] ?? html;
  const text = decode(
    main
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<(script|style|noscript|svg|nav|header|footer|aside|form|title)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<\/(p|div|li|h[1-6]|tr|section|blockquote|pre)>|<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, ' '),
  )
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
  return { title, text };
}

/** Form feeds mark sections for the text reader, so long pages are cited by part. */
export function toSections(text: string, size = 3000) {
  const sections: string[] = [''];
  for (const paragraph of text.split('\n')) {
    const last = sections.length - 1;
    if (sections[last] && sections[last].length + paragraph.length > size) sections.push(paragraph);
    else sections[last] += (sections[last] ? '\n' : '') + paragraph;
  }
  return sections.join('\f');
}

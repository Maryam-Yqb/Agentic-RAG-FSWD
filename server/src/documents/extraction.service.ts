import { BadRequestException, Injectable } from '@nestjs/common';
import { XMLParser } from 'fast-xml-parser';
import JSZip from 'jszip';
import { copyFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { createWorker, Worker } from 'tesseract.js';
import { extractText, getDocumentProxy, renderPageAsImage } from 'unpdf';

export const MAX_PAGES = 100;
export const OCR_LANGUAGES = ['eng', 'urd', 'eng+urd'] as const;
export type OcrLanguage = (typeof OCR_LANGUAGES)[number];
/** A PDF page with less text than this is treated as a scan and OCR'd. */
const MIN_TEXT_CHARS = 20;
const MAX_RENDER_PIXELS = 2500;

export const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
export const PPTX_MIME = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';

export type FileType =
  | 'application/pdf'
  | 'image/png'
  | 'image/jpeg'
  | typeof DOCX_MIME
  | typeof PPTX_MIME
  | 'text/plain';

export type UnitLabel = 'page' | 'slide' | 'section';

export function unitLabelFor(type: FileType): UnitLabel {
  if (type === PPTX_MIME) return 'slide';
  if (type === DOCX_MIME || type === 'text/plain') return 'section';
  return 'page';
}

/** Decides the type from the file's own bytes (and extension for plain text). */
export async function detectFileType(data: Buffer, filename = ''): Promise<FileType | null> {
  if (data.subarray(0, 5).toString('latin1') === '%PDF-') return 'application/pdf';
  if (data.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return 'image/png';
  if (data.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'))) return 'image/jpeg';

  // OOXML files (DOCX / PPTX) are ZIP archives starting with PK\x03\x04
  if (data.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]))) {
    try {
      const zip = await JSZip.loadAsync(data);
      if (zip.file('word/document.xml')) return DOCX_MIME;
      if (zip.file('ppt/presentation.xml') || Object.keys(zip.files).some((k) => /^ppt\/slides\/slide\d+\.xml$/.test(k))) {
        return PPTX_MIME;
      }
    } catch {
      return null;
    }
    return null;
  }

  if (filename.toLowerCase().endsWith('.txt') && !data.includes(0)) {
    return 'text/plain';
  }
  return null;
}

const orderedParser = new XMLParser({
  preserveOrder: true,
  removeNSPrefix: true,
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  trimValues: false,
});

const plainParser = new XMLParser({
  removeNSPrefix: true,
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
});

function isOcrImageName(name: string) {
  return /\.(png|jpe?g)$/i.test(name);
}

function resolveZipPath(baseDir: string, target: string) {
  if (target.startsWith('/')) return target.slice(1);
  const parts = [...baseDir.split('/').filter(Boolean), ...target.split('/')];
  const resolved: string[] = [];
  for (const part of parts) {
    if (part === '..') resolved.pop();
    else if (part !== '.') resolved.push(part);
  }
  return resolved.join('/');
}

@Injectable()
export class ExtractionService {
  /** Returns the text of each page, slide, or section. */
  async extract(
    data: Buffer,
    type: FileType,
    options: { maxPages?: number; language?: OcrLanguage } = {},
  ): Promise<{ units: string[]; unitLabel: UnitLabel }> {
    const maxPages = options.maxPages ?? MAX_PAGES;
    const unitLabel = unitLabelFor(type);

    let worker: Worker | undefined;
    const ocr = async (image: Buffer) => {
      try {
        worker ??= await this.createOcrWorker(options.language ?? 'eng');
        return (await worker.recognize(image)).data.text.trim();
      } catch {
        return '';
      }
    };

    try {
      if (type === 'image/png' || type === 'image/jpeg') {
        return { units: [await ocr(data)], unitLabel };
      }

      if (type === 'text/plain') {
        const text = data.toString('utf8').replace(/\r\n/g, '\n');
        const sections = text
          .split(/\f+/)
          .map((s) => s.trim())
          .filter(Boolean);
        return { units: sections.length ? sections : [''], unitLabel };
      }

      if (type === PPTX_MIME) {
        return { units: await this.extractPptx(data, ocr), unitLabel };
      }

      if (type === DOCX_MIME) {
        return { units: await this.extractDocx(data, ocr), unitLabel };
      }

      // PDF: copy because pdf.js takes ownership of the array it is given
      const pdf = await getDocumentProxy(new Uint8Array(data));
      if (Number.isFinite(maxPages) && pdf.numPages > maxPages) {
        throw new BadRequestException(`PDFs are limited to ${maxPages} pages`);
      }
      const { text } = await extractText(pdf, { mergePages: false });
      for (let i = 0; i < text.length; i++) {
        if (text[i].trim().length >= MIN_TEXT_CHARS) continue;
        const { width, height } = (await pdf.getPage(i + 1)).getViewport({ scale: 1 });
        const image = await renderPageAsImage(pdf, i + 1, {
          canvasImport: () => import('@napi-rs/canvas'),
          scale: Math.min(2, MAX_RENDER_PIXELS / Math.max(width, height)),
        });
        const scanned = await ocr(Buffer.from(image));
        if (scanned.length > text[i].trim().length) text[i] = scanned;
      }
      return { units: text, unitLabel };
    } catch (e) {
      if (e instanceof BadRequestException) throw e;
      throw new BadRequestException('Could not read this file. It may be damaged or password protected.');
    } finally {
      await worker?.terminate();
    }
  }

  private async extractPptx(data: Buffer, ocr: (img: Buffer) => Promise<string>): Promise<string[]> {
    const zip = await JSZip.loadAsync(data);
    const slideFiles = Object.keys(zip.files)
      .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
      .sort((a, b) => {
        const na = Number(a.match(/slide(\d+)\.xml/)?.[1] ?? 0);
        const nb = Number(b.match(/slide(\d+)\.xml/)?.[1] ?? 0);
        return na - nb;
      });

    const slides: string[] = [];
    for (const slidePath of slideFiles) {
      const xml = await zip.file(slidePath)!.async('string');
      const parsed = orderedParser.parse(xml);
      const texts: string[] = [];
      this.collectTextNodes(parsed, texts);

      // OCR any images referenced by this slide
      const slideName = slidePath.split('/').pop()!;
      const relsPath = `ppt/slides/_rels/${slideName}.rels`;
      const relsFile = zip.file(relsPath);
      if (relsFile) {
        const relsXml = await relsFile.async('string');
        const relsParsed = plainParser.parse(relsXml);
        const rels = relsParsed?.Relationships?.Relationship;
        const relList = Array.isArray(rels) ? rels : rels ? [rels] : [];
        for (const rel of relList) {
          const target = rel?.['@_Target'];
          if (!target || !isOcrImageName(target)) continue;
          const mediaPath = resolveZipPath('ppt/slides', target);
          const mediaFile = zip.file(mediaPath);
          if (mediaFile) {
            const ocrText = await ocr(await mediaFile.async('nodebuffer'));
            if (ocrText) texts.push(ocrText);
          }
        }
      }

      slides.push(texts.join(' ').replace(/\s+/g, ' ').trim());
    }
    return slides.length ? slides : [''];
  }

  private async extractDocx(data: Buffer, ocr: (img: Buffer) => Promise<string>): Promise<string[]> {
    const zip = await JSZip.loadAsync(data);
    const docFile = zip.file('word/document.xml');
    if (!docFile) throw new Error('Missing word/document.xml');

    // Map relationship IDs (r:embed / r:id) to media file paths
    const relMap = new Map<string, string>();
    const relsFile = zip.file('word/_rels/document.xml.rels');
    if (relsFile) {
      const relsParsed = plainParser.parse(await relsFile.async('string'));
      const rels = relsParsed?.Relationships?.Relationship;
      const relList = Array.isArray(rels) ? rels : rels ? [rels] : [];
      for (const rel of relList) {
        if (rel?.['@_Id'] && rel?.['@_Target']) {
          relMap.set(rel['@_Id'], resolveZipPath('word', rel['@_Target']));
        }
      }
    }

    const parsed = orderedParser.parse(await docFile.async('string'));
    const body = this.findOrderedTag(parsed, 'body') ?? parsed;

    const sections: string[] = [];
    let current: string[] = [];
    const ocrCache = new Map<string, string>();

    const getOcrForRel = async (rId: string) => {
      const mediaPath = relMap.get(rId);
      if (!mediaPath || !isOcrImageName(mediaPath)) return '';
      if (ocrCache.has(mediaPath)) return ocrCache.get(mediaPath)!;
      const mediaFile = zip.file(mediaPath);
      const text = mediaFile ? await ocr(await mediaFile.async('nodebuffer')) : '';
      ocrCache.set(mediaPath, text);
      return text;
    };

    const processNode = async (node: Record<string, unknown>) => {
      if ('p' in node) {
        const children = node.p as Record<string, unknown>[];
        const isHeading = this.isDocxHeading(children);
        if (isHeading && current.length > 0) {
          sections.push(current.join('\n').trim());
          current = [];
        }
        const texts: string[] = [];
        const embeds: string[] = [];
        this.collectTextAndEmbeds(children, texts, embeds);
        for (const rId of embeds) {
          const ocrText = await getOcrForRel(rId);
          if (ocrText) texts.push(ocrText);
        }
        const line = texts.join('').replace(/\s+/g, ' ').trim();
        if (line) current.push(line);
        return;
      }

      if ('tbl' in node) {
        const texts: string[] = [];
        const embeds: string[] = [];
        this.collectTextAndEmbeds(node.tbl as Record<string, unknown>[], texts, embeds);
        for (const rId of embeds) {
          const ocrText = await getOcrForRel(rId);
          if (ocrText) texts.push(ocrText);
        }
        const line = texts.join(' ').replace(/\s+/g, ' ').trim();
        if (line) current.push(line);
      }
    };

    if (Array.isArray(body)) {
      for (const node of body) {
        if (node && typeof node === 'object') {
          await processNode(node as Record<string, unknown>);
        }
      }
    }

    if (current.length > 0) {
      sections.push(current.join('\n').trim());
    }

    // Fallback: OCR any unreferenced media images in word/media/
    for (const [path, file] of Object.entries(zip.files)) {
      if (!file.dir && path.startsWith('word/media/') && isOcrImageName(path) && !ocrCache.has(path)) {
        const ocrText = await ocr(await file.async('nodebuffer'));
        if (ocrText) {
          if (sections.length === 0) sections.push(ocrText);
          else sections[sections.length - 1] += `\n${ocrText}`;
        }
      }
    }

    return sections.length ? sections : [''];
  }

  private findOrderedTag(nodes: unknown, tag: string): unknown[] | null {
    if (!Array.isArray(nodes)) return null;
    for (const node of nodes) {
      if (node && typeof node === 'object') {
        const rec = node as Record<string, unknown>;
        if (tag in rec && Array.isArray(rec[tag])) return rec[tag] as unknown[];
        for (const [k, v] of Object.entries(rec)) {
          if (k === ':@') continue;
          const found = this.findOrderedTag(v, tag);
          if (found) return found;
        }
      }
    }
    return null;
  }

  private isDocxHeading(pChildren: unknown): boolean {
    if (!Array.isArray(pChildren)) return false;
    for (const child of pChildren) {
      if (!child || typeof child !== 'object' || !('pPr' in child)) continue;
      const pPr = (child as Record<string, unknown>).pPr;
      if (!Array.isArray(pPr)) continue;
      for (const prop of pPr) {
        if (prop && typeof prop === 'object' && 'pStyle' in prop) {
          const attrs = (prop as Record<string, unknown>)[':@'] as Record<string, string> | undefined;
          const val = attrs?.['@_val'] || '';
          if (/^(Heading|Title)/i.test(val)) return true;
        }
      }
    }
    return false;
  }

  private collectTextNodes(node: unknown, out: string[]) {
    if (Array.isArray(node)) {
      for (const item of node) this.collectTextNodes(item, out);
      return;
    }
    if (!node || typeof node !== 'object') return;
    const rec = node as Record<string, unknown>;
    if ('t' in rec && Array.isArray(rec.t)) {
      for (const child of rec.t) {
        if (child && typeof child === 'object' && '#text' in child) {
          out.push(String((child as Record<string, unknown>)['#text']));
        }
      }
    }
    for (const [k, v] of Object.entries(rec)) {
      if (k === ':@' || k === 't') continue;
      this.collectTextNodes(v, out);
    }
  }

  private collectTextAndEmbeds(node: unknown, texts: string[], embeds: string[]) {
    if (Array.isArray(node)) {
      for (const item of node) this.collectTextAndEmbeds(item, texts, embeds);
      return;
    }
    if (!node || typeof node !== 'object') return;
    const rec = node as Record<string, unknown>;
    if ('t' in rec && Array.isArray(rec.t)) {
      for (const child of rec.t) {
        if (child && typeof child === 'object' && '#text' in child) {
          texts.push(String((child as Record<string, unknown>)['#text']));
        }
      }
    }
    if ('tab' in rec) texts.push(' ');
    if ('br' in rec) texts.push(' ');
    if ('blip' in rec) {
      const attrs = rec[':@'] as Record<string, string> | undefined;
      const rId = attrs?.['@_embed'] || attrs?.['@_link'];
      if (rId) embeds.push(rId);
    }
    for (const [k, v] of Object.entries(rec)) {
      if (k === ':@' || k === 't') continue;
      this.collectTextAndEmbeds(v, texts, embeds);
    }
  }

  private languageDir?: string;

  /** Tesseract reads every language from one folder, so the data files are gathered into one. */
  private trainedData() {
    if (!this.languageDir) {
      this.languageDir = mkdtempSync(join(tmpdir(), 'ocr-'));
      for (const language of ['eng', 'urd']) {
        const root = dirname(require.resolve(`@tesseract.js-data/${language}/package.json`));
        const name = `${language}.traineddata.gz`;
        copyFileSync(join(root, '4.0.0_best_int', name), join(this.languageDir, name));
      }
    }
    return this.languageDir;
  }

  private createOcrWorker(language: OcrLanguage) {
    return createWorker(language.split('+'), 1, {
      langPath: this.trainedData(),
      cacheMethod: 'none',
      // without a handler, a bad image crashes the process instead of rejecting
      errorHandler: () => {},
    });
  }
}

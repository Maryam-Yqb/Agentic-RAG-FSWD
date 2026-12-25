import { BadRequestException, Injectable } from '@nestjs/common';
import { dirname, join } from 'node:path';
import { createWorker, Worker } from 'tesseract.js';
import { extractText, getDocumentProxy, renderPageAsImage } from 'unpdf';

export const MAX_PAGES = 100;
/** A PDF page with less text than this is treated as a scan and OCR'd. */
const MIN_TEXT_CHARS = 20;
const MAX_RENDER_PIXELS = 2500;

export type FileType = 'application/pdf' | 'image/png' | 'image/jpeg';

/** Decides the type from the file's own bytes, not the name or header the client sent. */
export function detectFileType(data: Buffer): FileType | null {
  if (data.subarray(0, 5).toString('latin1') === '%PDF-') return 'application/pdf';
  if (data.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return 'image/png';
  if (data.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'))) return 'image/jpeg';
  return null;
}

@Injectable()
export class ExtractionService {
  /** Returns the text of each page; an image counts as a single page. */
  async extract(data: Buffer, type: FileType): Promise<string[]> {
    let worker: Worker | undefined;
    const ocr = async (image: Buffer) => {
      worker ??= await this.createOcrWorker();
      return (await worker.recognize(image)).data.text;
    };

    try {
      if (type !== 'application/pdf') return [await ocr(data)];

      // copy: pdf.js takes ownership of the array it is given
      const pdf = await getDocumentProxy(new Uint8Array(data));
      if (pdf.numPages > MAX_PAGES) {
        throw new BadRequestException(`PDFs are limited to ${MAX_PAGES} pages`);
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
        if (scanned.trim().length > text[i].trim().length) text[i] = scanned;
      }
      return text;
    } catch (e) {
      if (e instanceof BadRequestException) throw e;
      throw new BadRequestException('Could not read this file. It may be damaged or password protected.');
    } finally {
      await worker?.terminate();
    }
  }

  private createOcrWorker() {
    const dataDir = dirname(require.resolve('@tesseract.js-data/eng/package.json'));
    return createWorker('eng', 1, {
      langPath: join(dataDir, '4.0.0_best_int'),
      cacheMethod: 'none',
      // without a handler, a bad image crashes the process instead of rejecting
      errorHandler: () => {},
    });
  }
}

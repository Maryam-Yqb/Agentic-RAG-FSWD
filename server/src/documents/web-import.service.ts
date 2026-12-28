import { BadRequestException, Injectable } from '@nestjs/common';
import { AuthUser } from '../auth/auth-user';
import { DocumentsService } from './documents.service';
import { Fetched, safeFetch } from './safe-fetch';
import { htmlToText, toSections } from './web-text';

const MAX_CHARS = 200_000;

/** Turns a web link or pasted text into a document. */
@Injectable()
export class WebImportService {
  /** A field so tests can stand in for the network. */
  fetchPage: (url: string) => Promise<Fetched> = safeFetch;

  constructor(private readonly documents: DocumentsService) {}

  async fromUrl(user: AuthUser, link: string) {
    const page = await this.fetchPage(link);
    const type = page.type.split(';')[0].trim().toLowerCase();
    const host = new URL(page.url).hostname;

    if (type === 'application/pdf') {
      const name = decodeURIComponent(new URL(page.url).pathname.split('/').pop() || host).slice(0, 200);
      return this.documents.upload(user, name, page.body, { sourceUrl: page.url });
    }
    if (type !== 'text/html' && type !== 'text/plain') {
      throw new BadRequestException('Only web pages, text files and PDFs can be imported');
    }
    const raw = page.body.toString('utf8');
    const { title, text } = type === 'text/html' ? htmlToText(raw) : { title: '', text: raw };
    return this.save(user, title || host, text, page.url);
  }

  fromText(user: AuthUser, title: string, text: string) {
    return this.save(user, title, text);
  }

  private save(user: AuthUser, title: string, text: string, sourceUrl?: string) {
    const clean = text.replace(/\r\n/g, '\n').replace(/\0/g, '').trim().slice(0, MAX_CHARS);
    if (!clean) throw new BadRequestException('No readable text found');
    // the .txt ending tells the reader what this is
    const name = `${title.slice(0, 190).replace(/\.txt$/i, '')}.txt`;
    return this.documents.upload(user, name, Buffer.from(toSections(clean), 'utf8'), { sourceUrl });
  }
}

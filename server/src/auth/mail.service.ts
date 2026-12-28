import { Injectable, Logger } from '@nestjs/common';
import { createTransport, Transporter } from 'nodemailer';

/** Sends account emails through the SMTP server in SMTP_URL, when one is set. */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transport?: Transporter;

  /** Links in emails use APP_URL, never the request's Host header, which a caller controls. */
  get enabled() {
    return Boolean(process.env.SMTP_URL && process.env.MAIL_FROM && process.env.APP_URL);
  }

  async send(to: string, subject: string, text: string) {
    this.transport ??= createTransport(process.env.SMTP_URL);
    try {
      await this.transport.sendMail({ from: process.env.MAIL_FROM, to, subject, text });
    } catch (e) {
      // the address and the link stay out of the log
      this.logger.error(`Could not send "${subject}": ${(e as { code?: string }).code ?? 'unknown error'}`);
    }
  }
}

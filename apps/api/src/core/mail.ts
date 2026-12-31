import { Injectable, Logger } from '@nestjs/common';
import { createTransport, type Transporter } from 'nodemailer';
import { config } from './config';

@Injectable()
export class Mailer {
  private readonly log = new Logger('E-mail');
  private readonly transport: Transporter | null;
  /** Derniers messages en test et sur un PC sans serveur d'e-mail. */
  readonly outbox: { to: string; subject: string; text: string }[] = [];

  constructor() {
    const c = config();
    this.transport = c.SMTP_HOST
      ? createTransport({
          host: c.SMTP_HOST,
          port: c.SMTP_PORT,
          secure: c.SMTP_PORT === 465,
          connectionTimeout: 10_000,
          greetingTimeout: 10_000,
          socketTimeout: 20_000,
          requireTLS: c.NODE_ENV === 'production' && c.SMTP_PORT !== 465,
          auth: c.SMTP_USER ? { user: c.SMTP_USER, pass: c.SMTP_PASSWORD } : undefined,
        })
      : null;
  }

  async send(to: string, subject: string, text: string): Promise<void> {
    if (this.transport) {
      await this.transport.sendMail({ from: config().EMAIL_FROM, to, subject, text });
      return;
    }
    this.outbox.push({ to, subject, text });
    if (this.outbox.length > 100) this.outbox.shift();
    if (config().NODE_ENV === 'development')
      this.log.warn(`(non envoyé, SMTP absent) ${subject}\n${text}`);
  }
}

import { Injectable, Logger } from '@nestjs/common';

/**
 * Mailgun mailer. When MAILGUN_API_KEY + MAILGUN_DOMAIN are set, sends via the
 * Mailgun REST API. Otherwise an honest no-op: it logs "mail not configured"
 * and sends nothing (no fake sends anywhere). Tokens are never exposed in API
 * responses; without mail configuration they simply cannot be delivered, and
 * the flows document that state.
 */
@Injectable()
export class MailerService {
  private log = new Logger('Mailer');
  get configured() { return !!(process.env.MAILGUN_API_KEY && process.env.MAILGUN_DOMAIN); }

  async send(to: string, subject: string, text: string): Promise<boolean> {
    if (!this.configured) {
      this.log.warn(`mail not configured — not sending "${subject}" to ${to}`);
      return false;
    }
    const domain = process.env.MAILGUN_DOMAIN;
    const from = process.env.MAILGUN_FROM || `Numora Cloud <no-reply@${domain}>`;
    const body = new URLSearchParams({ from, to, subject, text });
    const res = await fetch(`https://api.mailgun.net/v3/${domain}/messages`, {
      method: 'POST',
      headers: { Authorization: 'Basic ' + Buffer.from(`api:${process.env.MAILGUN_API_KEY}`).toString('base64') },
      body,
    });
    if (!res.ok) this.log.error(`Mailgun send failed: ${res.status}`);
    return res.ok;
  }
}

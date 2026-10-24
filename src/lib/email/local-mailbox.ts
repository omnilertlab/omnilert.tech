import 'server-only';
import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import type { EmailDelivery, EmailMessage, Mailer } from '@/lib/email/index';
import type { EmailMode } from '@/lib/types';

/**
 * Local mailbox driver ([CFG-3], zero-environment first launch).
 *
 * Writes one JSON file and one HTML preview per message into `<DATA_DIR>/mailbox`,
 * which is exactly where an operator looks during local development. Nothing is
 * sent anywhere and no credentials are required. Bodies are written with the
 * message only; the mailbox never echoes them to stdout, so a magic-link token
 * cannot leak into logs or CI output.
 */

export interface StoredMail {
  readonly id: string;
  readonly to: string;
  readonly subject: string;
  readonly html: string;
  readonly text: string;
  readonly tag: string | null;
  readonly sentAt: number;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export class LocalMailbox implements Mailer {
  readonly mode: EmailMode = 'local-mailbox';
  private readonly dir: string;
  private readonly clock: () => Date;

  constructor(dir: string, clock: () => Date = () => new Date()) {
    this.dir = dir;
    this.clock = clock;
  }

  /** Absolute path of the mailbox directory. */
  get directory(): string {
    return this.dir;
  }

  async send(message: EmailMessage): Promise<EmailDelivery> {
    const sentAt = this.clock().getTime();
    const id = 'mail_' + sentAt.toString(36) + '_' + randomBytes(4).toString('hex');
    fs.mkdirSync(this.dir, { recursive: true });
    const record: StoredMail = {
      id,
      to: message.to,
      subject: message.subject,
      html: message.html,
      text: message.text,
      tag: message.tag ?? null,
      sentAt,
    };
    const safeName = id + '-' + message.to.replace(/[^a-z0-9]+/gi, '_').toLowerCase();
    fs.writeFileSync(path.join(this.dir, safeName + '.json'), JSON.stringify(record, null, 2), 'utf8');
    fs.writeFileSync(
      path.join(this.dir, safeName + '.html'),
      '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>' +
        escapeHtml(message.subject) +
        '</title></head><body><h1>' +
        escapeHtml(message.subject) +
        '</h1><p>To: ' +
        escapeHtml(message.to) +
        '</p>' +
        message.html +
        '</body></html>',
      'utf8',
    );
    return { id, mode: this.mode, subject: message.subject };
  }

  /** Read every stored message, newest first (operator tooling + tests). */
  list(): StoredMail[] {
    if (!fs.existsSync(this.dir)) return [];
    return fs
      .readdirSync(this.dir)
      .filter((name) => name.endsWith('.json'))
      .map((name) => JSON.parse(fs.readFileSync(path.join(this.dir, name), 'utf8')) as StoredMail)
      .sort((a, b) => b.sentAt - a.sentAt);
  }

  /** Most recent message for a recipient, or null. */
  lastTo(email: string): StoredMail | null {
    return this.list().find((mail) => mail.to.toLowerCase() === email.toLowerCase()) ?? null;
  }
}

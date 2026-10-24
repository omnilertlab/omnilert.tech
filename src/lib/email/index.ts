import 'server-only';
import path from 'node:path';
import { getConfig } from '@/lib/config';
import { LocalMailbox } from '@/lib/email/local-mailbox';
import { ResendMailer } from '@/lib/email/resend';
import type { EmailMode } from '@/lib/types';

/**
 * Email transport resolution ([CFG-3], zero-env first launch).
 *
 * Zero-environment mode writes messages to `.data/mailbox/` as JSON plus an HTML
 * preview, so magic links and password resets are readable without any provider.
 * Setting `RESEND_API_KEY` + `EMAIL_FROM` switches to live delivery. Both
 * drivers implement the same small interface, and neither ever logs message
 * bodies or tokens.
 */

export interface EmailMessage {
  readonly to: string;
  readonly subject: string;
  readonly text: string;
  readonly html: string;
  readonly tag?: string;
}

export interface EmailDelivery {
  readonly id: string;
  readonly mode: EmailMode;
  readonly subject: string;
}

export interface Mailer {
  readonly mode: EmailMode;
  send(message: EmailMessage): Promise<EmailDelivery>;
}

/** Resolve the mailer for the current configuration. */
export function createMailer(): Mailer {
  const config = getConfig();
  if (config.modes.email === 'live' && config.raw.RESEND_API_KEY && config.raw.EMAIL_FROM) {
    return new ResendMailer({ apiKey: config.raw.RESEND_API_KEY, from: config.raw.EMAIL_FROM });
  }
  return new LocalMailbox(path.resolve(config.dataDir, 'mailbox'));
}

let singleton: Mailer | null = null;

/** Process-wide mailer. */
export function getMailer(): Mailer {
  singleton ??= createMailer();
  return singleton;
}

/** Test hook: replace the process-wide mailer. */
export function setMailer(mailer: Mailer | null): void {
  singleton = mailer;
}

export { LocalMailbox } from '@/lib/email/local-mailbox';
export { ResendMailer } from '@/lib/email/resend';

import 'server-only';
import type { EmailDelivery, EmailMessage, Mailer } from '@/lib/email/index';
import type { EmailMode } from '@/lib/types';

/**
 * Resend transport ([CFG-3] live email).
 *
 * Activated only when both `RESEND_API_KEY` and `EMAIL_FROM` are set. The fetch
 * implementation is injectable so tests exercise the request shape without a
 * network call and without a key. Error messages never include the body, so a
 * magic-link token cannot reach a log through a failed send.
 */

export interface ResendOptions {
  readonly apiKey: string;
  readonly from: string;
  readonly fetchImpl?: typeof fetch;
  readonly baseUrl?: string;
}

interface ResendResponse {
  readonly id?: string;
}

export class ResendMailer implements Mailer {
  readonly mode: EmailMode = 'live';
  private readonly options: Required<Pick<ResendOptions, 'apiKey' | 'from' | 'baseUrl'>> & { fetchImpl: typeof fetch };

  constructor(options: ResendOptions) {
    this.options = {
      apiKey: options.apiKey,
      from: options.from,
      baseUrl: options.baseUrl ?? 'https://api.resend.com',
      fetchImpl: options.fetchImpl ?? fetch,
    };
  }

  async send(message: EmailMessage): Promise<EmailDelivery> {
    const response = await this.options.fetchImpl(this.options.baseUrl + '/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + this.options.apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: this.options.from,
        to: [message.to],
        subject: message.subject,
        text: message.text,
        html: message.html,
      }),
    });
    if (!response.ok) {
      throw new Error('Resend delivery failed with status ' + response.status);
    }
    const payload = (await response.json().catch(() => ({}))) as ResendResponse;
    return { id: payload.id ?? 'resend-unknown', mode: this.mode, subject: message.subject };
  }
}

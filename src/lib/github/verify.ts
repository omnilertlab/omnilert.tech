import 'server-only';
import { constantTimeEqual, hmacSha256 } from '@/lib/security/crypto';

/**
 * GitHub webhook verification ([WHK-1]).
 *
 * GitHub signs the raw body with HMAC-SHA256 and sends `X-Hub-Signature-256:
 * sha256=<hex>`. The comparison is constant-time, the delivery id is required
 * (it is the replay key for the ledger), and a missing secret is a refusal —
 * never a pass.
 */

export const GITHUB_SIGNATURE_HEADER = 'x-hub-signature-256';
export const GITHUB_DELIVERY_HEADER = 'x-github-delivery';
export const GITHUB_EVENT_HEADER = 'x-github-event';

/** Accepted signature schemes; anything else is malformed. */
const SCHEME = 'sha256=';

export type WebhookVerifyFailure =
  | 'missing_secret'
  | 'missing_signature'
  | 'malformed_signature'
  | 'bad_signature'
  | 'missing_delivery'
  | 'ambiguous_delivery'
  | 'stale_timestamp'
  | 'future_timestamp'
  | 'missing_timestamp';

export class WebhookVerificationError extends Error {
  readonly code: WebhookVerifyFailure;

  constructor(code: WebhookVerifyFailure, message?: string) {
    super(message ?? code);
    this.name = 'WebhookVerificationError';
    this.code = code;
  }
}

/** `sha256=<hex>` signature for a raw body. */
export function githubSignature(body: string, secret: string): string {
  return SCHEME + hmacSha256(body, secret);
}

export interface GithubVerifyInput {
  readonly secret: string | null | undefined;
  readonly body: string;
  readonly signature: string | null;
}

/** True only for a well-formed signature that matches the body. */
export function verifyGithubSignature(input: GithubVerifyInput): boolean {
  const secret = input.secret ?? '';
  if (secret.length === 0) return false;
  const header = input.signature ?? '';
  if (!header.startsWith(SCHEME)) return false;
  const presented = header.slice(SCHEME.length).trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(presented)) return false;
  return constantTimeEqual(githubSignature(input.body, secret), SCHEME + presented);
}

/** Verification that throws; the route maps the code to a status ([WHK-1]). */
export function requireGithubSignature(input: GithubVerifyInput): void {
  if ((input.secret ?? '').length === 0) throw new WebhookVerificationError('missing_secret');
  if (input.signature === null || input.signature.length === 0) throw new WebhookVerificationError('missing_signature');
  if (!input.signature.startsWith(SCHEME)) throw new WebhookVerificationError('malformed_signature');
  if (!verifyGithubSignature(input)) throw new WebhookVerificationError('bad_signature');
}

/** GitHub's delivery id; required because it is the replay key. */
export function requireDeliveryId(value: string | null | undefined): string {
  const id = (value ?? '').trim();
  if (id.length === 0) throw new WebhookVerificationError('missing_delivery');
  if (id.length > 200) throw new WebhookVerificationError('malformed_signature', 'delivery id is too long');
  return id;
}

/** Deploy hooks carry a timestamp too, so a captured body expires ([WHK-2]). */
export const TIMESTAMP_TOLERANCE_SECONDS = 300;

export function assertFreshTimestamp(
  timestampSeconds: number,
  options: { readonly now: number; readonly toleranceSeconds?: number },
): void {
  const tolerance = options.toleranceSeconds ?? TIMESTAMP_TOLERANCE_SECONDS;
  const nowSeconds = Math.floor(options.now / 1000);
  if (!Number.isFinite(timestampSeconds)) throw new WebhookVerificationError('missing_timestamp');
  if (timestampSeconds < nowSeconds - tolerance) throw new WebhookVerificationError('stale_timestamp');
  if (timestampSeconds > nowSeconds + tolerance) throw new WebhookVerificationError('future_timestamp');
}

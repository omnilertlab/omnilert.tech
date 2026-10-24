import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Clock } from '@/lib/types';
import { systemClock } from '@/lib/types';

/**
 * HMAC-SHA256 webhook signatures ([WHK-*], [SEC-10]).
 *
 * Header format: `sha256=<hex digest>`. Verification is constant-time and
 * enforces a timestamp tolerance to defeat replay attacks.
 */

export const SIGNATURE_HEADER = 'x-foundry-signature';
export const TIMESTAMP_HEADER = 'x-foundry-timestamp';

/** Sign `payload` and return the `sha256=<hex>` value. */
export function signPayload(payload: string, secret: string): string {
  if (secret.length === 0) throw new Error('Webhook secret must not be empty');
  return 'sha256=' + createHmac('sha256', secret).update(payload, 'utf8').digest('hex');
}

/** Sign a payload bound to a timestamp (prevents cross-time replay). */
export function signTimestamped(payload: string, secret: string, timestampSeconds: number): string {
  return signPayload(String(timestampSeconds) + '.' + payload, secret);
}

export interface VerifyOptions {
  readonly secret: string;
  readonly payload: string;
  readonly signature: string;
  readonly toleranceSeconds?: number;
  readonly timestampSeconds?: number;
  readonly now?: Clock;
}

export interface VerifyResult {
  readonly ok: boolean;
  readonly reason: 'ok' | 'malformed-signature' | 'missing-timestamp' | 'stale-timestamp' | 'future-timestamp' | 'mismatch';
}

function bytesEqual(a: string, b: string): boolean {
  const left = Buffer.from(a, 'utf8');
  const right = Buffer.from(b, 'utf8');
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

/** Constant-time signature verification with timestamp tolerance ([WHK-3]). */
export function verifyPayload(options: VerifyOptions): VerifyResult {
  const { secret, payload, signature } = options;
  const tolerance = options.toleranceSeconds ?? 300;
  const expectedPrefix = 'sha256=';
  if (!signature.startsWith(expectedPrefix)) return { ok: false, reason: 'malformed-signature' };
  if (typeof options.timestampSeconds !== 'number') {
    const expected = signPayload(payload, secret);
    return bytesEqual(expected, signature) ? { ok: true, reason: 'ok' } : { ok: false, reason: 'mismatch' };
  }
  const nowSeconds = Math.floor((options.now ?? systemClock)().getTime() / 1000);
  const skew = nowSeconds - options.timestampSeconds;
  if (skew > tolerance) return { ok: false, reason: 'stale-timestamp' };
  if (skew < -tolerance) return { ok: false, reason: 'future-timestamp' };
  const expected = signTimestamped(payload, secret, options.timestampSeconds);
  return bytesEqual(expected, signature) ? { ok: true, reason: 'ok' } : { ok: false, reason: 'mismatch' };
}

/** Build the header pair used when signing an outbound webhook. */
export function signatureHeaders(payload: string, secret: string, now: Clock = systemClock): Record<string, string> {
  const timestampSeconds = Math.floor(now().getTime() / 1000);
  return {
    [SIGNATURE_HEADER]: signTimestamped(payload, secret, timestampSeconds),
    [TIMESTAMP_HEADER]: String(timestampSeconds),
  };
}

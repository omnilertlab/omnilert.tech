import 'server-only';
import { createHmac } from 'node:crypto';
import { getConfig } from '@/lib/config';
import { resolveKv } from '@/lib/kv';
import { RateLimiter } from '@/lib/security/rate-limit';
import type { Clock, KVStore } from '@/lib/types';
import { systemClock } from '@/lib/types';

/**
 * Endpoint rate limits ([SEC-3]).
 *
 * Authentication endpoints are limited per identifier (email hash or IP), far
 * tighter than the global API budget: five password attempts and five TOTP
 * attempts per 5 minutes, three magic-link requests per 15 minutes. The limiter
 * is the existing sliding-window primitive over the configured KV store, with an
 * injectable clock so tests are deterministic.
 */

export interface AuthLimits {
  readonly login: RateLimiter;
  readonly totp: RateLimiter;
  readonly magicLink: RateLimiter;
  readonly global: RateLimiter;
}

export interface AuthLimitsOptions {
  readonly kv: KVStore;
  readonly now?: Clock;
  readonly windowSeconds?: number;
  readonly globalMax?: number;
}

/** Build the limiter set over an explicit store (tests). */
export function createAuthLimits(options: AuthLimitsOptions): AuthLimits {
  const now = options.now ?? systemClock;
  const windowSeconds = options.windowSeconds ?? 300;
  return {
    login: new RateLimiter(options.kv, { limit: 5, windowSeconds, now }),
    totp: new RateLimiter(options.kv, { limit: 5, windowSeconds, now }),
    magicLink: new RateLimiter(options.kv, { limit: 3, windowSeconds: 900, now }),
    global: new RateLimiter(options.kv, { limit: options.globalMax ?? 120, windowSeconds: 60, now }),
  };
}

let cached: AuthLimits | null = null;

/** Process-wide limits over the resolved KV store. */
export async function getAuthLimits(): Promise<AuthLimits> {
  if (cached) return cached;
  cached = createAuthLimits({ kv: await resolveKv() });
  return cached;
}

/** Test hook: clear the memoised limits. */
export function resetAuthLimits(): void {
  cached = null;
}

/** Identifier used for rate limiting: never the raw email ([PRIV-3]). */
export function limitKey(emailOrIp: string, secret: string = getConfig().security.sessionSecret): string {
  return createHmac('sha256', secret).update(emailOrIp.trim().toLowerCase()).digest('hex').slice(0, 32);
}

import type { Clock, KVStore } from '@/lib/types';
import { systemClock } from '@/lib/types';

/**
 * Sliding-window rate limiter over a {@link KVStore} with an injectable clock
 * ([CFG-6], [SEC-3]). Deterministic in tests.
 */

export interface RateLimitOptions {
  readonly limit: number;
  readonly windowSeconds: number;
  readonly now?: Clock;
}

export interface RateLimitResult {
  readonly allowed: boolean;
  readonly remaining: number;
  readonly resetAt: number;
  readonly count: number;
}

interface Bucket {
  hits: number[];
}

/** Sliding-window limiter keyed by `scope:identifier` ([SEC-3]). */
export class RateLimiter {
  private readonly store: KVStore;
  private readonly options: RateLimitOptions;
  private readonly now: Clock;

  constructor(store: KVStore, options: RateLimitOptions) {
    this.store = store;
    this.options = options;
    this.now = options.now ?? systemClock;
  }

  private key(scope: string, identifier: string): string {
    return 'ratelimit:' + scope + ':' + identifier;
  }

  async check(scope: string, identifier: string): Promise<RateLimitResult> {
    const key = this.key(scope, identifier);
    const nowMs = this.now().getTime();
    const windowMs = this.options.windowSeconds * 1000;
    const bucket = (await this.store.get<Bucket>(key)) ?? { hits: [] };
    const recent = bucket.hits.filter((hit) => hit > nowMs - windowMs);
    const allowed = recent.length < this.options.limit;
    if (allowed) recent.push(nowMs);
    const expiresAt = nowMs + windowMs;
    const ttlSeconds = Math.max(1, Math.ceil(windowMs / 1000));
    await this.store.set(key, { hits: recent } satisfies Bucket, ttlSeconds);
    const oldest = recent[0] ?? nowMs;
    return {
      allowed,
      remaining: Math.max(0, this.options.limit - recent.length),
      resetAt: oldest + windowMs,
      count: recent.length,
    };
  }

  /** Reset the counter for a scope+identifier (admin tooling). */
  async reset(scope: string, identifier: string): Promise<void> {
    await this.store.del(this.key(scope, identifier));
  }
}

/** Fixed-window counter built on `incr` (cheaper, used for analytics quotas). */
export async function fixedWindowIncrement(
  store: KVStore,
  key: string,
  limit: number,
  windowSeconds: number,
  now: Clock = systemClock,
): Promise<RateLimitResult> {
  const bucketKey = 'ratelimit:fixed:' + key + ':' + String(Math.floor(now().getTime() / (windowSeconds * 1000)));
  const count = await store.incr(bucketKey, windowSeconds);
  return {
    allowed: count <= limit,
    remaining: Math.max(0, limit - count),
    resetAt: (Math.floor(now().getTime() / (windowSeconds * 1000)) + 1) * windowSeconds * 1000,
    count,
  };
}

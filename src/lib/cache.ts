/**
 * KV-backed read-through cache with tag invalidation ([ARC-4], [ARC-5]).
 *
 * Design notes:
 * - Keys embed a resource (+ id) *and* a scope. Private and password-protected
 *   rows can only be cached under a `private:` scope, so a public key can never
 *   hold a row an anonymous visitor must not see ([AUD-DAT-2]).
 * - Tags are stored as key *sets* in KV, so invalidation is O(tags) not a scan.
 * - TTL is explicit per scope; there is no implicit default, because "forever"
 *   is the wrong cache policy for a CMS.
 * - The clock is injected ([CFG-6]) so expiry can be tested without waiting.
 */
import type { Clock, KVStore } from '@/lib/types';

export type CacheScope = 'public' | 'private';

export interface CacheEntryOptions {
  /** Seconds the entry stays valid. */
  readonly ttlSeconds: number;
  /** Resource tags invalidated together (see `TAGS` in `src/lib/services/tags.ts`). */
  readonly tags: readonly string[];
  /** Scope guard: private rows must use `private`. */
  readonly scope?: CacheScope;
}

interface Envelope<T> {
  readonly value: T;
  readonly tags: readonly string[];
  readonly expiresAt: number;
  readonly scope: CacheScope;
  readonly resource: string;
}

const TAG_INDEX_PREFIX = 'cache:tag:';
const KEY_PREFIX = 'cache:entry:';

export interface CacheOptions {
  readonly kv: KVStore;
  readonly clock?: Clock;
  /** Hard ceiling for any TTL, in seconds (default 1 hour). */
  readonly maxTtlSeconds?: number;
  /** Namespace prefix, so tests and environments never collide. */
  readonly namespace?: string;
}

export interface CacheStats {
  readonly hits: number;
  readonly misses: number;
  readonly invalidations: number;
}

/** Builds the deterministic cache key for one resource. */
export function cacheKey(scope: CacheScope, resource: string, id: string): string {
  return KEY_PREFIX + scope + ':' + resource + ':' + id;
}

/** Refuses to place a public-invisible row under a public key ([AUD-DAT-2]). */
export function assertScopeSafe(scope: CacheScope, visibility: string | null | undefined): void {
  if (visibility === undefined || visibility === null) return;
  const restricted = visibility === 'private' || visibility === 'password_protected';
  if (restricted && scope === 'public') {
    throw new Error('refusing to cache a ' + visibility + ' row under the public scope');
  }
}

export class ReadThroughCache {
  private readonly kv: KVStore;
  private readonly clock: Clock;
  private readonly maxTtlSeconds: number;
  private readonly namespace: string;
  private readonly counters: { hits: number; misses: number; invalidations: number } = { hits: 0, misses: 0, invalidations: 0 };

  constructor(options: CacheOptions) {
    this.kv = options.kv;
    this.clock = options.clock ?? (() => new Date());
    this.maxTtlSeconds = options.maxTtlSeconds ?? 3600;
    this.namespace = options.namespace ?? 'foundry';
  }

  private ns(key: string): string {
    return this.namespace + ':' + key;
  }

  /** Reads a cached value; returns null on miss or expiry ([ARC-4]). */
  async get<T>(scope: CacheScope, resource: string, id: string): Promise<T | null> {
    const raw = await this.kv.get<Envelope<T>>(this.ns(cacheKey(scope, resource, id)));
    if (!raw) {
      this.counters.misses += 1;
      return null;
    }
    if (raw.expiresAt <= this.clock().getTime()) {
      await this.kv.del(this.ns(cacheKey(scope, resource, id)));
      this.counters.misses += 1;
      return null;
    }
    this.counters.hits += 1;
    return raw.value;
  }

  /** Writes a value and indexes it under every tag ([ARC-4]). */
  async set<T>(
    scope: CacheScope,
    resource: string,
    id: string,
    value: T,
    options: CacheEntryOptions,
  ): Promise<void> {
    const ttl = Math.min(options.ttlSeconds, this.maxTtlSeconds);
    if (!Number.isFinite(ttl) || ttl <= 0) throw new Error('cache TTL must be a positive number of seconds');
    const key = cacheKey(scope, resource, id);
    const envelope: Envelope<T> = {
      value,
      tags: options.tags,
      expiresAt: this.clock().getTime() + ttl * 1000,
      scope,
      resource,
    };
    await this.kv.set(this.ns(key), envelope, ttl);
    for (const tag of options.tags) {
      const indexKey = this.ns(TAG_INDEX_PREFIX + tag);
      const existing = (await this.kv.get<string[]>(indexKey)) ?? [];
      if (!existing.includes(key)) await this.kv.set(indexKey, [...existing, key]);
    }
  }

  /**
   * Read-through: returns the cached value or fills it with `load`.
   * The loader runs at most once per miss (single-flight per key is left to the
   * caller's KV lock, which is why `withLock` is exposed on the store).
   */
  async getOrLoad<T>(
    scope: CacheScope,
    resource: string,
    id: string,
    load: () => Promise<T | null>,
    options: CacheEntryOptions,
  ): Promise<T | null> {
    const cached = await this.get<T>(scope, resource, id);
    if (cached !== null) return cached;
    const loaded = await load();
    if (loaded !== null) await this.set(scope, resource, id, loaded, options);
    return loaded;
  }

  /** Invalidates every key registered under the given tags ([ARC-5]). */
  async invalidateTags(tags: readonly string[]): Promise<number> {
    let removed = 0;
    for (const tag of tags) {
      const indexKey = this.ns(TAG_INDEX_PREFIX + tag);
      const keys = (await this.kv.get<string[]>(indexKey)) ?? [];
      for (const key of keys) {
        if (await this.kv.del(this.ns(key))) removed += 1;
      }
      await this.kv.del(indexKey);
      this.counters.invalidations += 1;
    }
    return removed;
  }

  /** Drops one entry and returns whether it existed. */
  async invalidate(scope: CacheScope, resource: string, id: string): Promise<boolean> {
    this.counters.invalidations += 1;
    return this.kv.del(this.ns(cacheKey(scope, resource, id)));
  }

  /** Observable counters for tests and the admin dashboard. */
  stats(): CacheStats {
    return { ...this.counters };
  }

  /** Test/dev helper: wipe every entry in this namespace. */
  async clear(): Promise<number> {
    const keys = await this.kv.keys(this.ns(''));
    let removed = 0;
    for (const key of keys) {
      if (await this.kv.del(key)) removed += 1;
    }
    return removed;
  }
}

/** Convenience factory ([ARC-4]). */
export function createCache(options: CacheOptions): ReadThroughCache {
  return new ReadThroughCache(options);
}

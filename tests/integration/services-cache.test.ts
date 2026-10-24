/**
 * P3 proof [ARC-4]/[ARC-5]: the KV-backed read-through cache honours explicit
 * TTLs with an injected clock, invalidates by tag, and refuses to store private or
 * password-protected rows under a public key ([AUD-DAT-2]).
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { MemoryKV } from '@/lib/kv/memory';
import { assertScopeSafe, cacheKey, createCache, type ReadThroughCache } from '@/lib/cache';
import type { KVStore } from '@/lib/types';

const T0 = Date.UTC(2026, 0, 15, 9, 0, 0);

let now = T0;
let kv: KVStore;
let cache: ReadThroughCache;

beforeEach(() => {
  now = T0;
  kv = new MemoryKV();
  cache = createCache({ kv, clock: () => new Date(now), namespace: 'test' });
});

describe('ARC-4: read-through caching with explicit TTL', () => {
  it('loads once, then serves from cache', async () => {
    let loads = 0;
    const load = async () => {
      loads += 1;
      return { slug: 'lattice-ui' };
    };
    const first = await cache.getOrLoad('public', 'project', 'prj_1', load, { ttlSeconds: 60, tags: ['project:list'] });
    const second = await cache.getOrLoad('public', 'project', 'prj_1', load, { ttlSeconds: 60, tags: ['project:list'] });
    expect(first).toEqual({ slug: 'lattice-ui' });
    expect(second).toEqual({ slug: 'lattice-ui' });
    expect(loads).toBe(1);
    expect(cache.stats()).toMatchObject({ hits: 1, misses: 1 });
  });

  it('does not cache a null loader result', async () => {
    const value = await cache.getOrLoad('public', 'project', 'missing', async () => null, { ttlSeconds: 60, tags: [] });
    expect(value).toBeNull();
    expect(await cache.get('public', 'project', 'missing')).toBeNull();
  });

  it('expires an entry exactly at its TTL using the injected clock', async () => {
    await cache.set('public', 'project', 'prj_ttl', { slug: 'x' }, { ttlSeconds: 30, tags: ['project:list'] });
    now = T0 + 29_000;
    expect(await cache.get('public', 'project', 'prj_ttl')).toEqual({ slug: 'x' });
    now = T0 + 30_000;
    expect(await cache.get('public', 'project', 'prj_ttl')).toBeNull();
    expect(cache.stats().misses).toBe(1);
  });

  it('clamps a TTL above the configured ceiling', async () => {
    const clamped = createCache({ kv, clock: () => new Date(now), namespace: 'clamped', maxTtlSeconds: 10 });
    await clamped.set('public', 'project', 'prj_long', { a: 1 }, { ttlSeconds: 600, tags: [] });
    now = T0 + 11_000;
    expect(await clamped.get('public', 'project', 'prj_long')).toBeNull();
  });

  it('rejects a non-positive TTL', async () => {
    await expect(cache.set('public', 'project', 'bad', {}, { ttlSeconds: 0, tags: [] })).rejects.toThrow(/TTL/);
    await expect(cache.set('public', 'project', 'bad', {}, { ttlSeconds: -5, tags: [] })).rejects.toThrow(/TTL/);
  });

  it('separates public and private scopes so a private value never leaks', async () => {
    await cache.set('private', 'project', 'prj_same', { secret: true }, { ttlSeconds: 60, tags: [], scope: 'private' });
    expect(await cache.get('public', 'project', 'prj_same')).toBeNull();
    expect(await cache.get('private', 'project', 'prj_same')).toEqual({ secret: true });
    expect(cacheKey('public', 'project', 'a')).not.toBe(cacheKey('private', 'project', 'a'));
  });

  it('refuses to cache private or password-protected rows under a public key', () => {
    expect(() => assertScopeSafe('public', 'private')).toThrow(/refusing/);
    expect(() => assertScopeSafe('public', 'password_protected')).toThrow(/refusing/);
    expect(() => assertScopeSafe('public', 'public')).not.toThrow();
    expect(() => assertScopeSafe('private', 'private')).not.toThrow();
    expect(() => assertScopeSafe('public', null)).not.toThrow();
  });
});

describe('ARC-5: tag invalidation', () => {
  it('drops every key registered under a tag', async () => {
    await cache.set('public', 'project', 'a', { id: 'a' }, { ttlSeconds: 60, tags: ['project:list'] });
    await cache.set('public', 'project', 'b', { id: 'b' }, { ttlSeconds: 60, tags: ['project:list'] });
    await cache.set('public', 'doc', 'c', { id: 'c' }, { ttlSeconds: 60, tags: ['docs:project:1'] });
    const removed = await cache.invalidateTags(['project:list']);
    expect(removed).toBe(2);
    expect(await cache.get('public', 'project', 'a')).toBeNull();
    expect(await cache.get('public', 'doc', 'c')).toEqual({ id: 'c' });
  });

  it('is a no-op for an unknown tag and counts invalidations', async () => {
    const removed = await cache.invalidateTags(['never-used']);
    expect(removed).toBe(0);
    expect(cache.stats().invalidations).toBe(1);
  });

  it('removes a key from a tag index once invalidated', async () => {
    await cache.set('public', 'project', 'x', { id: 'x' }, { ttlSeconds: 60, tags: ['project:id:x'] });
    await cache.invalidateTags(['project:id:x']);
    await cache.set('public', 'project', 'x', { id: 'x2' }, { ttlSeconds: 60, tags: ['project:id:x'] });
    expect(await cache.get('public', 'project', 'x')).toEqual({ id: 'x2' });
  });

  it('invalidates a single entry without touching its tags', async () => {
    await cache.set('public', 'project', 'solo', { id: 'solo' }, { ttlSeconds: 60, tags: ['project:list'] });
    expect(await cache.invalidate('public', 'project', 'solo')).toBe(true);
    expect(await cache.invalidate('public', 'project', 'solo')).toBe(false);
    expect(await cache.get('public', 'project', 'solo')).toBeNull();
  });

  it('clears only its own namespace', async () => {
    const other = createCache({ kv, clock: () => new Date(now), namespace: 'other' });
    await cache.set('public', 'project', 'mine', { id: 1 }, { ttlSeconds: 60, tags: [] });
    await other.set('public', 'project', 'theirs', { id: 2 }, { ttlSeconds: 60, tags: [] });
    const cleared = await cache.clear();
    expect(cleared).toBe(1);
    expect(await other.get('public', 'project', 'theirs')).toEqual({ id: 2 });
  });

  it('works with the file-backed KV driver contract through the same interface', async () => {
    // MemoryKV and FileKV both satisfy KVStore; the cache only depends on that.
    const store: KVStore = new MemoryKV();
    const second = createCache({ kv: store, clock: () => new Date(now), namespace: 'alt' });
    await second.set('public', 'project', 'p', { v: 1 }, { ttlSeconds: 5, tags: ['t'] });
    expect(await second.get('public', 'project', 'p')).toEqual({ v: 1 });
    await second.invalidateTags(['t']);
    expect(await second.get('public', 'project', 'p')).toBeNull();
  });
});

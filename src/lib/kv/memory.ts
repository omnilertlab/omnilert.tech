import type { KVStore } from '@/lib/types';

interface Entry {
  value: unknown;
  /** Absolute expiry in ms, or null when the key never expires. */
  expiresAt: number | null;
}

/**
 * In-memory KV driver ([ARC-2]). Used by tests, `VITEST=true` and as the
 * last-resort fallback when the filesystem is not writable.
 */
export class MemoryKV implements KVStore {
  private readonly store = new Map<string, Entry>();
  private readonly locks = new Set<string>();
  private readonly now: () => number;

  constructor(now: () => number = () => Date.now()) {
    this.now = now;
  }

  private live(key: string): Entry | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (entry.expiresAt !== null && entry.expiresAt <= this.now()) {
      this.store.delete(key);
      return null;
    }
    return entry;
  }

  async get<T>(key: string): Promise<T | null> {
    const entry = this.live(key);
    return entry ? (structuredClone(entry.value) as T) : null;
  }

  async set<T>(key: string, value: T, ttlSeconds?: number): Promise<void> {
    const expiresAt = typeof ttlSeconds === 'number' && Number.isFinite(ttlSeconds)
      ? this.now() + Math.max(0, ttlSeconds) * 1000
      : null;
    this.store.set(key, { value: structuredClone(value), expiresAt });
  }

  async del(key: string): Promise<boolean> {
    const existed = this.live(key) !== null;
    this.store.delete(key);
    return existed;
  }

  async keys(prefix = ''): Promise<string[]> {
    const result: string[] = [];
    for (const key of [...this.store.keys()]) {
      if (this.live(key) && key.startsWith(prefix)) result.push(key);
    }
    return result.sort();
  }

  async incr(key: string, ttlSeconds?: number): Promise<number> {
    const current = this.live(key);
    const base = current && typeof current.value === 'number' ? current.value : 0;
    const next = base + 1;
    const expiresAt = current?.expiresAt ?? (typeof ttlSeconds === 'number' ? this.now() + Math.max(0, ttlSeconds) * 1000 : null);
    this.store.set(key, { value: next, expiresAt });
    return next;
  }

  async ttl(key: string): Promise<number> {
    const entry = this.live(key);
    if (!entry) return -2;
    if (entry.expiresAt === null) return -1;
    return Math.max(0, Math.ceil((entry.expiresAt - this.now()) / 1000));
  }

  async withLock<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
    const lockKey = 'lock:' + key;
    const deadline = this.now() + ttlMs;
    while (this.locks.has(lockKey)) {
      if (this.now() > deadline) throw new Error('Lock timeout for ' + key);
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    this.locks.add(lockKey);
    try {
      return await fn();
    } finally {
      this.locks.delete(lockKey);
    }
  }
}

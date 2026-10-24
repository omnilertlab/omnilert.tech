import type { KVStore } from '@/lib/types';

interface UpstashResult {
  result: unknown;
  error?: string;
}

/** Upstash Redis REST driver ([ARC-2]) used when Upstash credentials are configured. */
export class UpstashKV implements KVStore {
  private readonly url: string;
  private readonly token: string;
  private readonly fetcher: typeof fetch;

  constructor(url: string, token: string, fetcher: typeof fetch = fetch) {
    this.url = url.replace(/\/+$/, '');
    this.token = token;
    this.fetcher = fetcher;
  }

  private async command<T>(parts: (string | number)[]): Promise<T> {
    const response = await this.fetcher(this.url, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + this.token,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(parts),
    });
    if (!response.ok) throw new Error('Upstash request failed with status ' + String(response.status));
    const payload = (await response.json()) as UpstashResult;
    if (payload.error) throw new Error('Upstash error: ' + payload.error);
    return payload.result as T;
  }

  async get<T>(key: string): Promise<T | null> {
    const raw = await this.command<string | null>(['GET', key]);
    if (raw === null) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return raw as unknown as T;
    }
  }

  async set<T>(key: string, value: T, ttlSeconds?: number): Promise<void> {
    const payload = JSON.stringify(value);
    if (typeof ttlSeconds === 'number' && ttlSeconds > 0) {
      await this.command(['SET', key, payload, 'EX', Math.max(1, Math.trunc(ttlSeconds))]);
    } else {
      await this.command(['SET', key, payload]);
    }
  }

  async del(key: string): Promise<boolean> {
    const removed = await this.command<number>(['DEL', key]);
    return removed > 0;
  }

  async keys(prefix = ''): Promise<string[]> {
    const found = await this.command<string[]>(['KEYS', prefix.length > 0 ? prefix + '*' : '*']);
    return (found ?? []).sort();
  }

  async incr(key: string, ttlSeconds?: number): Promise<number> {
    const next = await this.command<number>(['INCR', key]);
    if (typeof ttlSeconds === 'number' && ttlSeconds > 0) {
      const current = await this.ttl(key);
      if (current === -1) await this.command(['EXPIRE', key, Math.max(1, Math.trunc(ttlSeconds))]);
    }
    return next;
  }

  async ttl(key: string): Promise<number> {
    return this.command<number>(['TTL', key]);
  }

  async withLock<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
    const lockKey = 'lock:' + key;
    const acquired = await this.command<string | null>(['SET', lockKey, '1', 'NX', 'PX', Math.max(1, ttlMs)]);
    if (acquired !== 'OK') throw new Error('Lock busy for ' + key);
    try {
      return await fn();
    } finally {
      await this.command(['DEL', lockKey]);
    }
  }
}

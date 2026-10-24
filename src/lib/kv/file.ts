import fs from 'node:fs/promises';
import path from 'node:path';
import type { KVStore } from '@/lib/types';

const SAFE_KEY = /^[A-Za-z0-9._:-]{1,200}$/;

interface FileEntry {
  value: unknown;
  expiresAt: number | null;
}

/** File-backed KV driver storing one JSON document per key under `DATA_DIR/kv` ([ARC-2]). */
export class FileKV implements KVStore {
  private readonly dir: string;
  private readonly now: () => number;
  private readonly locks = new Map<string, Promise<unknown>>();

  constructor(dir: string, now: () => number = () => Date.now()) {
    this.dir = dir;
    this.now = now;
  }

  private filePath(key: string): string {
    if (!SAFE_KEY.test(key)) throw new Error('Invalid KV key: ' + key);
    const encoded = encodeURIComponent(key).replace(/%/g, '_');
    return path.join(this.dir, encoded + '.json');
  }

  private async read(key: string): Promise<FileEntry | null> {
    try {
      const raw = await fs.readFile(this.filePath(key), 'utf8');
      const parsed = JSON.parse(raw) as FileEntry;
      if (parsed.expiresAt !== null && parsed.expiresAt <= this.now()) {
        await this.del(key);
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  async get<T>(key: string): Promise<T | null> {
    const entry = await this.read(key);
    return entry ? (entry.value as T) : null;
  }

  async set<T>(key: string, value: T, ttlSeconds?: number): Promise<void> {
    await fs.mkdir(this.dir, { recursive: true });
    const expiresAt = typeof ttlSeconds === 'number' && Number.isFinite(ttlSeconds)
      ? this.now() + Math.max(0, ttlSeconds) * 1000
      : null;
    const target = this.filePath(key);
    const temp = target + '.' + process.pid + '.' + String(Math.trunc(this.now())) + '.tmp';
    const payload: FileEntry = { value, expiresAt };
    await fs.writeFile(temp, JSON.stringify(payload), 'utf8');
    await fs.rename(temp, target);
  }

  async del(key: string): Promise<boolean> {
    try {
      await fs.unlink(this.filePath(key));
      return true;
    } catch {
      return false;
    }
  }

  async keys(prefix = ''): Promise<string[]> {
    let names: string[] = [];
    try {
      names = await fs.readdir(this.dir);
    } catch {
      return [];
    }
    const out: string[] = [];
    for (const name of names) {
      if (!name.endsWith('.json')) continue;
      const key = decodeURIComponent(name.slice(0, -5).replace(/_/g, '%'));
      if (!key.startsWith(prefix)) continue;
      if ((await this.read(key)) !== null) out.push(key);
    }
    return out.sort();
  }

  async incr(key: string, ttlSeconds?: number): Promise<number> {
    const entry = await this.read(key);
    const base = entry && typeof entry.value === 'number' ? entry.value : 0;
    const next = base + 1;
    const remainingTtl = entry?.expiresAt == null ? undefined : Math.max(0, (entry.expiresAt - this.now()) / 1000);
    await this.set(key, next, remainingTtl ?? ttlSeconds);
    return next;
  }

  async ttl(key: string): Promise<number> {
    const entry = await this.read(key);
    if (!entry) return -2;
    if (entry.expiresAt === null) return -1;
    return Math.max(0, Math.ceil((entry.expiresAt - this.now()) / 1000));
  }

  async withLock<T>(key: string, _ttlMs: number, fn: () => Promise<T>): Promise<T> {
    const previous = this.locks.get(key) ?? Promise.resolve();
    const current = previous.then(fn, fn);
    this.locks.set(key, current.catch(() => undefined));
    return current;
  }
}

/** Returns true when the directory can be created and written. */
export async function isWritableDir(dir: string): Promise<boolean> {
  try {
    await fs.mkdir(dir, { recursive: true });
    const probe = path.join(dir, '.probe-' + process.pid);
    await fs.writeFile(probe, 'ok', 'utf8');
    await fs.unlink(probe);
    return true;
  } catch {
    return false;
  }
}

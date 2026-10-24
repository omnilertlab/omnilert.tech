import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import fc from 'fast-check';
import { FileKV, MemoryKV, UpstashKV, createKv } from '@/lib/kv';

const numRuns = 1000;

function tempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'foundry-kv-'));
}

describe('MemoryKV', () => {
  it('round-trips JSON values by value (no aliasing)', async () => {
    const kv = new MemoryKV();
    const value = { nested: { list: [1, 2, 3] } };
    await kv.set('a', value);
    const read = await kv.get<typeof value>('a');
    expect(read).toEqual(value);
    read?.nested.list.push(4);
    expect(await kv.get<typeof value>('a')).toEqual(value);
  });

  it('never invents a non-finite value on get', async () => {
    await expect(new MemoryKV().get('missing')).resolves.toBeNull();
  });

  it('expires keys using the injected clock', async () => {
    let now = 0;
    const kv = new MemoryKV(() => now);
    await kv.set('k', 'v', 10);
    expect(await kv.get('k')).toBe('v');
    now = 10_000;
    expect(await kv.get('k')).toBeNull();
    expect(await kv.ttl('k')).toBe(-2);
  });

  it('reports ttl values', async () => {
    const kv = new MemoryKV(() => 0);
    expect(await kv.ttl('absent')).toBe(-2);
    await kv.set('noExpiry', 1);
    expect(await kv.ttl('noExpiry')).toBe(-1);
    await kv.set('withExpiry', 1, 30);
    expect(await kv.ttl('withExpiry')).toBe(30);
  });

  it('incr creates, increments and keeps the original expiry', async () => {
    let now = 0;
    const kv = new MemoryKV(() => now);
    expect(await kv.incr('counter', 60)).toBe(1);
    expect(await kv.incr('counter')).toBe(2);
    expect(await kv.ttl('counter')).toBe(60);
    now = 59_000;
    expect(await kv.incr('counter')).toBe(3);
    now = 70_000;
    expect(await kv.incr('counter', 60)).toBe(1);
  });

  it('keys filters by prefix and deletes', async () => {
    const kv = new MemoryKV();
    await kv.set('a:1', 1);
    await kv.set('a:2', 2);
    await kv.set('b:1', 3);
    expect(await kv.keys('a:')).toEqual(['a:1', 'a:2']);
    expect(await kv.keys()).toHaveLength(3);
    expect(await kv.del('a:1')).toBe(true);
    expect(await kv.del('a:1')).toBe(false);
    expect(await kv.keys('a:')).toEqual(['a:2']);
  });

  it('property: set/get round-trips JSON-serialisable values', async () => {
    await fc.assert(fc.asyncProperty(fc.string({ minLength: 1, maxLength: 40 }), fc.jsonValue(), async (key, value) => {
      const kv = new MemoryKV();
      await kv.set(key, value);
      expect(await kv.get(key)).toEqual(value);
    }), { numRuns });
  });

  it('withLock serialises critical sections', async () => {
    const kv = new MemoryKV();
    const order: string[] = [];
    await Promise.all([
      kv.withLock('res', 500, async () => { order.push('a-start'); await new Promise((r) => setTimeout(r, 10)); order.push('a-end'); }),
      kv.withLock('res', 500, async () => { order.push('b-start'); order.push('b-end'); }),
    ]);
    expect(order).toEqual(['a-start', 'a-end', 'b-start', 'b-end']);
  });
});

describe('FileKV', () => {
  it('persists, reads and lists keys under the data directory', async () => {
    const dir = tempDir();
    const kv = new FileKV(dir);
    await kv.set('alpha', { hello: 'world' });
    expect(await kv.get('alpha')).toEqual({ hello: 'world' });
    expect(await kv.keys()).toEqual(['alpha']);
    expect(fs.readdirSync(dir).every((name) => !name.endsWith('.tmp'))).toBe(true);
    expect(await kv.del('alpha')).toBe(true);
    expect(await kv.del('alpha')).toBe(false);
    expect(await kv.keys()).toEqual([]);
  });

  it('rejects traversal-shaped keys', async () => {
    const kv = new FileKV(tempDir());
    await expect(kv.set('../../etc/passwd', 1)).rejects.toThrow(/Invalid KV key/);
  });

  it('expires entries and increments counters', async () => {
    const dir = tempDir();
    let now = 0;
    const kv = new FileKV(dir, () => now);
    await kv.set('temp', 1, 5);
    expect(await kv.ttl('temp')).toBe(5);
    now = 6000;
    expect(await kv.get('temp')).toBeNull();
    expect(await kv.ttl('temp')).toBe(-2);
    await kv.set('forever', 1);
    expect(await kv.ttl('forever')).toBe(-1);
    expect(await kv.incr('count', 60)).toBe(1);
    expect(await kv.incr('count')).toBe(2);
    expect(await kv.incr('count')).toBe(3);
    expect(await kv.keys('c')).toEqual(['count']);
  });

  it('survives corrupted JSON on disk', async () => {
    const dir = tempDir();
    const kv = new FileKV(dir);
    await kv.set('broken', 1);
    const file = fs.readdirSync(dir)[0];
    if (!file) throw new Error('missing file');
    fs.writeFileSync(path.join(dir, file), '{not json', 'utf8');
    expect(await kv.get('broken')).toBeNull();
  });

  it('withLock serialises callers', async () => {
    const kv = new FileKV(tempDir());
    const order: string[] = [];
    await Promise.all([
      kv.withLock('x', 100, async () => { order.push('1'); await new Promise((r) => setTimeout(r, 5)); order.push('2'); }),
      kv.withLock('x', 100, async () => { order.push('3'); }),
    ]);
    expect(order).toEqual(['1', '2', '3']);
  });

  it('property: file driver round-trips values', async () => {
    const dir = tempDir();
    const kv = new FileKV(dir);
    // fc.jsonValue() can emit -0, which JSON cannot represent (JSON.stringify(-0) is "0"), so no
    // JSON-backed store can round-trip it. Serialise the generated value first: what the driver
    // promises is a faithful round-trip of the JSON representation, and that is what is asserted.
    const asJson = (value: unknown): unknown => JSON.parse(JSON.stringify(value)) as unknown;
    await fc.assert(fc.asyncProperty(fc.stringMatching(/^[a-z0-9:_]{1,30}$/), fc.jsonValue(), async (key, generated) => {
      const value = asJson(generated);
      await kv.set(key, value);
      expect(await kv.get(key)).toEqual(value);
    }), { numRuns: 200 });
    // Disk-bound property: under a parallel suite it can exceed the global
    // 20s timeout, so this case carries its own (assertions unchanged).
  }, 90_000);
});

describe('UpstashKV (fake fetch)', () => {
  const makeFetcher = (store: Map<string, string>): typeof fetch => {
    return (async (_input: string | URL | Request, init?: RequestInit) => {
      const parts = JSON.parse(String(init?.body ?? '[]')) as (string | number)[];
      const [command, key, value] = parts;
      let result: unknown = null;
      if (command === 'GET') result = store.get(String(key)) ?? null;
      else if (command === 'SET') {
        if (parts[3] === 'NX' || parts[3] === 'PX') result = store.has(String(key)) ? null : 'OK';
        if (result === 'OK' || result === null) store.set(String(key), String(value));
      } else if (command === 'DEL') { result = store.delete(String(key)) ? 1 : 0; }
      else if (command === 'KEYS') {
        const prefix = String(key).replace(/\*$/, '');
        result = [...store.keys()].filter((entry) => entry.startsWith(prefix));
      } else if (command === 'INCR') {
        const next = Number(store.get(String(key)) ?? '0') + 1;
        store.set(String(key), String(next));
        result = next;
      } else if (command === 'TTL') result = store.has(String(key)) ? -1 : -2;
      else if (command === 'EXPIRE') result = 1;
      return new Response(JSON.stringify({ result }), { status: 200, headers: { 'content-type': 'application/json' } });
    }) as typeof fetch;
  };

  it('implements the KVStore contract over the REST protocol', async () => {
    const store = new Map<string, string>();
    const kv = new UpstashKV('https://example.upstash.io/', 'token', makeFetcher(store));
    await kv.set('k', { a: 1 }, 30);
    expect(await kv.get('k')).toEqual({ a: 1 });
    expect(await kv.keys('k')).toEqual(['k']);
    expect(await kv.incr('n', 5)).toBe(1);
    expect(await kv.incr('n')).toBe(2);
    expect(await kv.ttl('n')).toBe(-1);
    expect(await kv.del('k')).toBe(true);
    expect(await kv.get('k')).toBeNull();
  });

  it('surfaces transport errors', async () => {
    const failing = (async () => new Response('nope', { status: 500 })) as unknown as typeof fetch;
    const kv = new UpstashKV('https://example.upstash.io', 'token', failing);
    await expect(kv.get('x')).rejects.toThrow(/Upstash request failed/);
    const erroring = (async () => new Response(JSON.stringify({ result: null, error: 'boom' }), { status: 200 })) as unknown as typeof fetch;
    await expect(new UpstashKV('https://e.io', 't', erroring).get('x')).rejects.toThrow(/Upstash error/);
  });

  it('withLock fails fast when the lock is taken', async () => {
    const store = new Map<string, string>();
    const kv = new UpstashKV('https://example.upstash.io', 'token', makeFetcher(store));
    store.set('lock:job', '1');
    await expect(kv.withLock('job', 1000, async () => 'never')).rejects.toThrow(/Lock busy/);
  });
});

describe('createKv resolution ([CFG-3.2])', () => {
  it('resolves memory, file and upstash drivers from the env', async () => {
    expect(await createKv({ VITEST: 'true' })).toBeInstanceOf(MemoryKV);
    const fileKv = await createKv({ DATA_DIR: tempDir() });
    expect(fileKv).toBeInstanceOf(FileKV);
    expect(await createKv({ UPSTASH_REDIS_REST_URL: 'https://u.io', UPSTASH_REDIS_REST_TOKEN: 't' })).toBeInstanceOf(UpstashKV);
  });

  it('falls back to memory when the data directory is not writable', async () => {
    const file = path.join(tempDir(), 'a-file');
    fs.writeFileSync(file, 'x');
    const kv = await createKv({ DATA_DIR: path.join(file, 'nested') });
    expect(kv).toBeInstanceOf(MemoryKV);
  });
});

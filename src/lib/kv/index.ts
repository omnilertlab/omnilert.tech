import path from 'node:path';
import { getConfig } from '@/lib/config';
import { getEnv } from '@/lib/env';
import type { EnvMap, KVStore } from '@/lib/types';
import { resolveModes } from '@/lib/config';
import { FileKV, isWritableDir } from './file';
import { MemoryKV } from './memory';
import { UpstashKV } from './upstash';

export { FileKV } from './file';
export { MemoryKV } from './memory';
export { UpstashKV } from './upstash';

/** Build the KV store for an explicit env map (pure, no process.env). */
export async function createKv(env: EnvMap): Promise<KVStore> {
  const modes = resolveModes(env);
  const dataDir = env.DATA_DIR ?? '.data';
  if (modes.kv === 'upstash' && env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN) {
    return new UpstashKV(env.UPSTASH_REDIS_REST_URL, env.UPSTASH_REDIS_REST_TOKEN);
  }
  if (modes.kv === 'memory') return new MemoryKV();
  const dir = path.join(dataDir, 'kv');
  const writable = await isWritableDir(dir);
  if (!writable) {
    console.warn('[kv] data directory is not writable, falling back to the memory driver');
    return new MemoryKV();
  }
  return new FileKV(dir);
}

let singleton: KVStore | null = null;

/** Process-wide KV store resolved from the live config ([CFG-3]). */
export async function resolveKv(): Promise<KVStore> {
  if (singleton) return singleton;
  const config = getConfig();
  singleton = await createKv({
    KV_DRIVER: config.raw.KV_DRIVER,
    DATA_DIR: config.dataDir,
    VITEST: getEnv('VITEST'),
    ...(config.raw.UPSTASH_REDIS_REST_URL ? { UPSTASH_REDIS_REST_URL: config.raw.UPSTASH_REDIS_REST_URL } : {}),
    ...(config.raw.UPSTASH_REDIS_REST_TOKEN ? { UPSTASH_REDIS_REST_TOKEN: config.raw.UPSTASH_REDIS_REST_TOKEN } : {}),
  });
  return singleton;
}

/** Test helper: drop the process-wide KV singleton. */
export function resetKv(): void {
  singleton = null;
}

import path from 'node:path';
import { getConfig, resolveModes } from '@/lib/config';
import { getEnv } from '@/lib/env';
import type { BlobStore, EnvMap } from '@/lib/types';
import { LocalBlobStore } from './local';
import { MemoryBlobStore } from './memory';
import { S3BlobStore } from './s3';

export { LocalBlobStore } from './local';
export { MemoryBlobStore, assertSafeBlobKey, blobEtag } from './memory';
export { S3BlobStore } from './s3';

/** Build a blob store for an explicit env map ([CFG-3.3]). */
export function createBlob(env: EnvMap): BlobStore {
  const modes = resolveModes(env);
  const dataDir = env.DATA_DIR ?? '.data';
  if (modes.blob === 's3' && env.R2_ENDPOINT && env.R2_BUCKET && env.R2_ACCESS_KEY_ID && env.R2_SECRET_ACCESS_KEY) {
    return new S3BlobStore({
      endpoint: env.R2_ENDPOINT,
      bucket: env.R2_BUCKET,
      accessKeyId: env.R2_ACCESS_KEY_ID,
      secretAccessKey: env.R2_SECRET_ACCESS_KEY,
      ...(env.R2_PUBLIC_BASE_URL ? { publicBaseUrl: env.R2_PUBLIC_BASE_URL } : {}),
    });
  }
  if (env.VITEST === 'true') return new MemoryBlobStore();
  return new LocalBlobStore(path.join(dataDir, 'media'));
}

let singleton: BlobStore | null = null;

/** Process-wide blob store resolved from the live config. */
export function resolveBlob(): BlobStore {
  if (singleton) return singleton;
  const config = getConfig();
  singleton = createBlob({
    FORCE_MOCK: config.raw.FORCE_MOCK,
    DATA_DIR: config.dataDir,
    VITEST: getEnv('VITEST'),
    ...(config.raw.R2_ENDPOINT ? { R2_ENDPOINT: config.raw.R2_ENDPOINT } : {}),
    ...(config.raw.R2_BUCKET ? { R2_BUCKET: config.raw.R2_BUCKET } : {}),
    ...(config.raw.R2_ACCESS_KEY_ID ? { R2_ACCESS_KEY_ID: config.raw.R2_ACCESS_KEY_ID } : {}),
    ...(config.raw.R2_SECRET_ACCESS_KEY ? { R2_SECRET_ACCESS_KEY: config.raw.R2_SECRET_ACCESS_KEY } : {}),
  });
  return singleton;
}

/** Test helper: drop the process-wide blob singleton. */
export function resetBlob(): void {
  singleton = null;
}

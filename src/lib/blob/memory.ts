import { createHash } from 'node:crypto';
import type { BlobMetadata, BlobStore } from '@/lib/types';

interface Stored {
  bytes: Uint8Array;
  meta: BlobMetadata;
}

/** Constant-time-ish etag for a byte payload. */
export function blobEtag(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex').slice(0, 32);
}

/** Reject keys that could escape the storage root. */
export function assertSafeBlobKey(key: string): void {
  if (key.length === 0 || key.length > 512) throw new Error('Invalid blob key length');
  if (key.startsWith('/') || key.includes('\\') || key.includes('..') || /[\u0000-\u001f]/.test(key)) {
    throw new Error('Unsafe blob key: ' + key);
  }
  if (/^[a-z]+:/i.test(key)) throw new Error('Unsafe blob key scheme: ' + key);
}

/** In-memory blob driver used by tests and the S3 fallback. */
export class MemoryBlobStore implements BlobStore {
  private readonly blobs = new Map<string, Stored>();
  private readonly now: () => number;

  constructor(now: () => number = () => Date.now()) {
    this.now = now;
  }

  async put(key: string, bytes: Uint8Array, contentType: string): Promise<BlobMetadata> {
    assertSafeBlobKey(key);
    const meta: BlobMetadata = {
      key,
      size: bytes.byteLength,
      contentType,
      createdAt: new Date(this.now()).toISOString(),
      etag: blobEtag(bytes),
    };
    this.blobs.set(key, { bytes: new Uint8Array(bytes), meta });
    return meta;
  }

  async get(key: string): Promise<{ bytes: Uint8Array; meta: BlobMetadata } | null> {
    assertSafeBlobKey(key);
    const found = this.blobs.get(key);
    if (!found) return null;
    return { bytes: new Uint8Array(found.bytes), meta: found.meta };
  }

  async del(key: string): Promise<boolean> {
    assertSafeBlobKey(key);
    return this.blobs.delete(key);
  }

  async list(prefix = ''): Promise<BlobMetadata[]> {
    return [...this.blobs.values()]
      .filter((entry) => entry.meta.key.startsWith(prefix))
      .map((entry) => entry.meta)
      .sort((a, b) => a.key.localeCompare(b.key));
  }

  async stat(key: string): Promise<BlobMetadata | null> {
    assertSafeBlobKey(key);
    return this.blobs.get(key)?.meta ?? null;
  }

  async getSignedDownloadUrl(_key?: string, _ttlSeconds?: number): Promise<string | null> {
    return null;
  }
}

import fs from 'node:fs/promises';
import path from 'node:path';
import type { BlobMetadata, BlobStore } from '@/lib/types';
import { assertSafeBlobKey, blobEtag } from './memory';

/** Filesystem blob driver rooted at `DATA_DIR/media` ([ARC-3]). */
export class LocalBlobStore implements BlobStore {
  private readonly root: string;
  private readonly now: () => number;

  constructor(root: string, now: () => number = () => Date.now()) {
    this.root = path.resolve(root);
    this.now = now;
  }

  private resolve(key: string): string {
    assertSafeBlobKey(key);
    const full = path.resolve(this.root, key);
    const relative = path.relative(this.root, full);
    if (relative.startsWith('..') || path.isAbsolute(relative)) throw new Error('Unsafe blob key: ' + key);
    return full;
  }

  private sidecar(key: string): string {
    return this.resolve(key) + '.meta.json';
  }

  async put(key: string, bytes: Uint8Array, contentType: string): Promise<BlobMetadata> {
    const target = this.resolve(key);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, bytes);
    const meta: BlobMetadata = {
      key,
      size: bytes.byteLength,
      contentType,
      createdAt: new Date(this.now()).toISOString(),
      etag: blobEtag(bytes),
    };
    await fs.writeFile(this.sidecar(key), JSON.stringify(meta), 'utf8');
    return meta;
  }

  async get(key: string): Promise<{ bytes: Uint8Array; meta: BlobMetadata } | null> {
    const meta = await this.stat(key);
    if (!meta) return null;
    const buffer = await fs.readFile(this.resolve(key));
    return { bytes: new Uint8Array(buffer), meta };
  }

  async del(key: string): Promise<boolean> {
    try {
      await fs.unlink(this.resolve(key));
      await fs.unlink(this.sidecar(key)).catch(() => undefined);
      return true;
    } catch {
      return false;
    }
  }

  async list(prefix = ''): Promise<BlobMetadata[]> {
    const out: BlobMetadata[] = [];
    const walk = async (dir: string): Promise<void> => {
      let entries;
      try {
        entries = await fs.readdir(dir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          await walk(full);
          continue;
        }
        if (entry.name.endsWith('.meta.json')) continue;
        const key = path.relative(this.root, full).split(path.sep).join('/');
        if (!key.startsWith(prefix)) continue;
        const meta = await this.stat(key);
        if (meta) out.push(meta);
      }
    };
    await walk(this.root);
    return out.sort((a, b) => a.key.localeCompare(b.key));
  }

  async stat(key: string): Promise<BlobMetadata | null> {
    try {
      const raw = await fs.readFile(this.sidecar(key), 'utf8');
      return JSON.parse(raw) as BlobMetadata;
    } catch {
      try {
        const stats = await fs.stat(this.resolve(key));
        return {
          key,
          size: stats.size,
          contentType: 'application/octet-stream',
          createdAt: stats.mtime.toISOString(),
          etag: blobEtag(new Uint8Array(0)),
        };
      } catch {
        return null;
      }
    }
  }

  async getSignedDownloadUrl(_key?: string, _ttlSeconds?: number): Promise<string | null> {
    return null;
  }
}

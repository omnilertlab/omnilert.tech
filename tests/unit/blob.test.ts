import { beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import fc from 'fast-check';
import React, { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ProjectLedger, type LedgerProject } from '@/components/project-ledger';
import { LocalBlobStore, MemoryBlobStore, S3BlobStore, assertSafeBlobKey, blobEtag, createBlob } from '@/lib/blob';
import { fallbackLogo, fallbackLogoDataUrl, fnv1a, initials } from '@/lib/brand/fallback-logo';
import { sanitizeSvg } from '@/lib/security/sanitize-svg';

const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);

function tempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'foundry-blob-'));
}

const safeKey = fc.stringMatching(/^[a-z0-9][a-z0-9/-]{0,60}$/).map((key) => key.replace(/\/\//g, '-'));

describe('MemoryBlobStore ([ARC-3])', () => {
  it('puts, stats, lists and deletes blobs', async () => {
    const store = new MemoryBlobStore(() => 0);
    const meta = await store.put('logos/a.svg', bytes('<svg/>'), 'image/svg+xml');
    expect(meta.size).toBe(6);
    expect(meta.etag).toBe(blobEtag(bytes('<svg/>')));
    expect(meta.createdAt).toBe('1970-01-01T00:00:00.000Z');
    expect(await store.list('logos/')).toHaveLength(1);
    expect(await store.list('other/')).toHaveLength(0);
    expect((await store.get('logos/a.svg'))?.bytes.byteLength).toBe(6);
    expect(await store.stat('logos/a.svg')).toEqual(meta);
    expect(await store.stat('missing')).toBeNull();
    expect(await store.del('logos/a.svg')).toBe(true);
    expect(await store.get('logos/a.svg')).toBeNull();
    expect(await store.getSignedDownloadUrl('logos/a.svg')).toBeNull();
  });

  it('property: payloads round-trip byte-for-byte', async () => {
    await fc.assert(fc.asyncProperty(safeKey, fc.string({ maxLength: 400 }), async (key, text) => {
      const store = new MemoryBlobStore();
      await store.put(key, bytes(text), 'text/plain');
      const read = await store.get(key);
      expect(read).not.toBeNull();
      expect(new TextDecoder().decode(read?.bytes ?? new Uint8Array())).toBe(text);
    }), { numRuns: 1000 });
  });
});

describe('key safety', () => {
  it('rejects traversal and absolute keys', () => {
    for (const key of ['../x', '/etc/passwd', 'a/../../b', 'a\\b', 'http://evil', '', 'a\u0000b']) {
      expect(() => assertSafeBlobKey(key)).toThrow();
    }
    expect(() => assertSafeBlobKey('logos/a.svg')).not.toThrow();
  });

  it('property: no accepted key escapes the root', () => {
    fc.assert(fc.property(fc.string({ maxLength: 40 }), (key) => {
      try {
        assertSafeBlobKey(key);
        expect(key.includes('..')).toBe(false);
        expect(key.startsWith('/')).toBe(false);
      } catch {
        expect(true).toBe(true);
      }
    }), { numRuns: 1000 });
  });
});

describe('LocalBlobStore', () => {
  it('writes under the root and lists recursively', async () => {
    const root = tempDir();
    const store = new LocalBlobStore(root);
    await store.put('a/b/c.txt', bytes('hello'), 'text/plain');
    expect(fs.existsSync(path.join(root, 'a/b/c.txt'))).toBe(true);
    expect(await store.list('a/')).toHaveLength(1);
    expect(await store.list()).toHaveLength(1);
    expect(await store.get('a/b/c.txt').then((found) => found?.meta.contentType)).toBe('text/plain');
    expect(await store.stat('missing.txt')).toBeNull();
    expect(await store.del('a/b/c.txt')).toBe(true);
    expect(await store.del('a/b/c.txt')).toBe(false);
    await expect(store.getSignedDownloadUrl()).resolves.toBeNull();
  });

  it('stat falls back to raw file metadata when the sidecar is gone', async () => {
    const root = tempDir();
    const store = new LocalBlobStore(root);
    await store.put('orphan.txt', bytes('x'), 'text/plain');
    fs.unlinkSync(path.join(root, 'orphan.txt.meta.json'));
    const meta = await store.stat('orphan.txt');
    expect(meta?.contentType).toBe('application/octet-stream');
  });
});

describe('S3BlobStore (fake fetch, signed requests)', () => {
  it('signs and issues PUT/GET/DELETE/LIST calls', async () => {
    const calls: { method: string; url: string; auth: string | null }[] = [];
    const fetcher = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input);
      const headers = new Headers(init?.headers);
      calls.push({ method: String(init?.method), url, auth: headers.get('authorization') });
      if (init?.method === 'PUT') return new Response('', { status: 200 });
      if (init?.method === 'DELETE') return new Response(null, { status: 200 });
      if (url.includes('list-type=2')) {
        return new Response('<ListBucketResult><Contents><Key>a.txt</Key><LastModified>2024-01-01T00:00:00Z</LastModified><ETag>"abc"</ETag><Size>3</Size></Contents></ListBucketResult>', { status: 200 });
      }
      return new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { 'content-type': 'image/png' } });
    }) as unknown as typeof fetch;
    const store = new S3BlobStore({ endpoint: 'https://r2.example.com', bucket: 'media', accessKeyId: 'AK', secretAccessKey: 'SK', publicBaseUrl: 'https://cdn.example.com', fetcher, now: () => 0 });
    const meta = await store.put('a.txt', bytes('abc'), 'text/plain');
    expect(meta.size).toBe(3);
    const read = await store.get('a.txt');
    expect(read?.bytes.byteLength).toBe(3);
    expect(await store.stat('a.txt')).not.toBeNull();
    expect((await store.list('a'))[0]?.key).toBe('a.txt');
    expect(await store.del('a.txt')).toBe(true);
    expect(await store.getSignedDownloadUrl('a.txt')).toBe('https://cdn.example.com/a.txt');
    expect(calls.every((call) => call.auth?.startsWith('AWS4-HMAC-SHA256'))).toBe(true);
  });

  it('returns null for missing objects and throws on failures', async () => {
    const notFound = (async () => new Response('', { status: 404 })) as unknown as typeof fetch;
    const store = new S3BlobStore({ endpoint: 'https://r2.example.com', bucket: 'b', accessKeyId: 'a', secretAccessKey: 's', fetcher: notFound });
    expect(await store.get('x')).toBeNull();
    expect(await store.getSignedDownloadUrl('x')).toBeNull();
    const failing = (async () => new Response('', { status: 500 })) as unknown as typeof fetch;
    const broken = new S3BlobStore({ endpoint: 'https://r2.example.com', bucket: 'b', accessKeyId: 'a', secretAccessKey: 's', fetcher: failing });
    await expect(broken.put('x', bytes('y'), 'text/plain')).rejects.toThrow(/S3 PUT failed/);
    await expect(broken.list()).rejects.toThrow(/S3 LIST failed/);
  });
});

describe('createBlob resolution ([CFG-3.3])', () => {
  it('resolves s3 only with full R2 credentials, local otherwise', () => {
    expect(createBlob({})).toBeInstanceOf(LocalBlobStore);
    expect(createBlob({ VITEST: 'true' })).toBeInstanceOf(MemoryBlobStore);
    expect(createBlob({ R2_ENDPOINT: 'https://r2.example.com', R2_BUCKET: 'b', R2_ACCESS_KEY_ID: 'k', R2_SECRET_ACCESS_KEY: 's' })).toBeInstanceOf(S3BlobStore);
  });
});

describe('ProjectLedger source-first presentation contract', () => {
  beforeEach(() => {
    (globalThis as unknown as { React?: unknown }).React = React;
  });

  function project(overrides: Partial<LedgerProject> = {}): LedgerProject {
    return {
      slug: 'atlas',
      name: 'Atlas',
      tagline: 'A resilient project',
      status: 'in_development',
      stack: ['TypeScript'],
      contentOrigin: 'github',
      githubSyncedAt: null,
      links: [{ label: 'Repository', href: 'https://github.com/example/atlas', kind: 'repo' }],
      ...overrides,
    };
  }

  it('distinguishes a linked repository from a successful source sync', () => {
    const linked = renderToStaticMarkup(createElement(ProjectLedger, { projects: [project()] }));
    expect(linked).toContain('Source available');
    expect(linked).not.toMatch(/GitHub source synced|Stars|Commits \/ 30d|Health|Uptime|Velocity|Percentile/i);

    const synced = renderToStaticMarkup(createElement(ProjectLedger, {
      projects: [project({ githubSyncedAt: new Date('2026-11-27T12:00:00.000Z') })],
    }));
    expect(synced).toContain('GitHub source synced 27 Nov 2026');
  });

  it('opens external sources safely and uses a Markdown fallback without a repository', () => {
    const linked = renderToStaticMarkup(createElement(ProjectLedger, { projects: [project()] }));
    expect(linked).toContain('href="https://github.com/example/atlas"');
    expect(linked).toContain('target="_blank"');
    expect(linked).toContain('rel="noreferrer noopener"');
    expect(linked).toContain('min-h-11');
    expect(linked).not.toContain('href="/projects/atlas.md"');

    const maintained = renderToStaticMarkup(createElement(ProjectLedger, {
      projects: [project({ contentOrigin: 'manual', links: [] })],
    }));
    expect(maintained).toContain('Published project');
    expect(maintained).toContain('href="/projects/atlas.md"');
    expect(maintained).not.toContain('View source');
  });

  it('escapes source-record text and states an empty ledger honestly', () => {
    const unsafe = renderToStaticMarkup(createElement(ProjectLedger, {
      projects: [project({ name: '<script>alert(1)</script>', tagline: '<img src=x onerror=alert(1)>' })],
    }));
    expect(unsafe).not.toContain('<script>');
    expect(unsafe).not.toContain('<img src=x');
    expect(unsafe).toContain('&lt;script&gt;');

    const empty = renderToStaticMarkup(createElement(ProjectLedger, { projects: [] }));
    expect(empty).toContain('No public work is published yet.');
    expect(empty).not.toContain('<article');
  });
});

describe('fallback logo ([BRAND-2])', () => {
  it('produces deterministic, sanitizable SVG', () => {
    const svg = fallbackLogo('Atelier Foundry', { size: 128 });
    expect(svg).toBe(fallbackLogo('Atelier Foundry', { size: 128 }));
    expect(svg).toContain('AF');
    expect(sanitizeSvg(svg).ok).toBe(true);
    expect(fallbackLogo('x', { accent: 'not-a-color' })).not.toContain('not-a-color');
    expect(fallbackLogo('x', { size: 1000 })).toContain('width="512"');
    expect(fallbackLogo('x', { size: 4 })).toContain('width="32"');
  });

  it('expands three-digit hex accents and rejects unsafe color syntax', () => {
    expect(fallbackLogo('x', { accent: '#abc' })).toContain('fill="#aabbcc"');
    const unsafe = fallbackLogo('x', { accent: 'rgb("><script>)' });
    expect(unsafe).not.toContain('<script>');
    expect(sanitizeSvg(unsafe).ok).toBe(true);
  });

  it('escapes markup in initials and keeps output XML-safe', () => {
    const logo = fallbackLogo('<script>alert(1)</script>');
    expect(logo).not.toContain('<script');
    expect(sanitizeSvg(logo).ok).toBe(true);
  });

  it('initials/hash helpers behave for edge inputs', () => {
    expect(initials('')).toBe('AF');
    expect(initials('Foundry')).toBe('F');
    expect(initials('  alpha  beta gamma  ')).toBe('AB');
    expect(fnv1a('abc')).toBe(fnv1a('abc'));
    expect(fnv1a('abc')).not.toBe(fnv1a('abd'));
    expect(fallbackLogoDataUrl('Atelier Foundry')).toMatch(/^data:image\/svg\+xml;base64,/);
    fc.assert(fc.property(fc.string({ maxLength: 40 }), (name) => {
      expect(sanitizeSvg(fallbackLogo(name)).ok).toBe(true);
    }), { numRuns: 1000 });
  });
});

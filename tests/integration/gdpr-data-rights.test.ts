/**
 * P5 integration proof [PRIV-2], [PRIV-3], [PRIV-4], [MED-1], [OPS-1].
 *
 * Data rights are proven at the storage layer as well as the route: the waitlist
 * keeps only ciphertext plus a blind index, the export/erasure path needs the
 * emailed token, the media handler refuses traversal and answers 304/206, and the
 * health/pulse endpoints tell the truth without leaking anything about visitors.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { auditLogs, analyticsRollups, waitlistEntries } from '@/lib/db/schema';
import {
  emailBlindIndex,
  eraseWaitlistEntries,
  exportWaitlistEntries,
  submitWaitlistEntry,
  waitlistCounts,
  confirmWaitlistEntry,
  unsubscribeWaitlistEntry,
  type WaitlistKeys,
} from '@/lib/waitlist';
import { buildOpenApiDocument } from '@/lib/openapi';
import { checkHealth } from '@/lib/health';
import { pulseCounters, recordPageview, dayKey } from '@/lib/pulse';
import { serveMedia } from '@/lib/media';
import { sha256 } from '@/lib/security/crypto';
import { blobEtag } from '@/lib/blob';
import type { BlobMetadata, BlobStore } from '@/lib/types';
import { createHarness, type Harness } from './service-harness';
import { pointRuntimeAt } from './auth-route-harness';

const HOOK_TIMEOUT_MS = 120_000;
const MASTER_KEY = '3c'.repeat(32);
const KEYS: WaitlistKeys = { encryptionKeyHex: MASTER_KEY, blindIndexSecret: 'blind-index-secret-for-tests' };
const ROUTE_KEYS: WaitlistKeys = { encryptionKeyHex: MASTER_KEY, blindIndexSecret: sha256('waitlist-blind-index:' + MASTER_KEY) };
const EMAIL = 'reader@example.test';

let harness: Harness;

async function loadRoute<T>(specifier: string): Promise<T> {
  vi.resetModules();
  return (await import(/* @vite-ignore */ specifier)) as T;
}

beforeEach(async () => {
  harness = await createHarness();
  pointRuntimeAt(harness.dir);
  process.env.MASTER_ENCRYPTION_KEY = MASTER_KEY;
  vi.resetModules();
}, HOOK_TIMEOUT_MS);

afterEach(() => {
  delete process.env.MASTER_ENCRYPTION_KEY;
  harness.close();
  vi.resetModules();
});

function memoryBlob(objects: Map<string, { bytes: Uint8Array; meta: BlobMetadata }>): BlobStore {
  return {
    put: async (key, bytes, contentType) => {
      const meta: BlobMetadata = {
        key,
        size: bytes.byteLength,
        contentType,
        createdAt: new Date(0).toISOString(),
        etag: 'etag-' + key,
      };
      objects.set(key, { bytes, meta });
      return meta;
    },
    get: async (key) => objects.get(key) ?? null,
    del: async (key) => objects.delete(key),
    list: async () => [...objects.values()].map((entry) => entry.meta),
    stat: async (key) => objects.get(key)?.meta ?? null,
    getSignedDownloadUrl: async () => null,
  };
}

describe('PRIV-3: waitlist keeps no readable address at rest', () => {
  it('stores ciphertext plus a blind index and never echoes the address', async () => {
    const sent: { to: string; text: string; subject: string }[] = [];
    const result = await submitWaitlistEntry(
      {
        db: harness.db,
        keys: KEYS,
        now: harness.context.clock().getTime(),
        sendMail: async (message) => {
          sent.push({ to: message.to, text: message.text, subject: message.subject });
        },
      },
      { email: EMAIL, consent: true, source: 'web' },
    );
    expect(result.status).toBe('pending');
    expect(sent).toHaveLength(1);
    expect(sent[0]?.to).toBe(EMAIL);
    const rows = await harness.db.select().from(waitlistEntries);
    expect(rows).toHaveLength(1);
    const row = rows[0];
    if (!row) throw new Error('expected a waitlist row');
    expect(row.emailCiphertext.length).toBeGreaterThan(20);
    expect(row.emailCiphertext).not.toContain(EMAIL);
    expect(row.emailCiphertext).not.toContain('example.test');
    expect(row.emailBlindIndex).toBe(emailBlindIndex(EMAIL, KEYS));
    expect(row.emailBlindIndex).not.toContain(EMAIL);
    expect(row.confirmationToken).not.toBeNull();
    const emailedToken = sent[0]?.text.match(/token=([^\s]+)/)?.[1] ?? '';
    expect(emailedToken.length).toBeGreaterThan(16);
    // Only the hash is stored, so a database read cannot confirm the address.
    expect(row.confirmationToken).not.toBe(emailedToken);
    expect(row.confirmationToken).toMatch(/^[0-9a-f]{64}$/);
    const audits = await harness.db.select().from(auditLogs);
    expect(audits.some((entry) => entry.action === 'waitlist.signup')).toBe(true);
  });

  it('answers an identical result for a duplicate signup', async () => {
    const deps = { db: harness.db, keys: KEYS, now: harness.context.clock().getTime(), sendMail: async () => undefined };
    const first = await submitWaitlistEntry(deps, { email: EMAIL, consent: true, source: 'web' });
    const second = await submitWaitlistEntry(deps, { email: EMAIL.toUpperCase(), consent: true, source: 'web' });
    expect(second.id).toBe(first.id);
    expect(second.status).toBe(first.status);
    expect(await harness.db.select().from(waitlistEntries)).toHaveLength(1);
  });

  it('confirms exactly once from the emailed token, then unsubscribes', async () => {
    let token = '';
    await submitWaitlistEntry(
      {
        db: harness.db,
        keys: KEYS,
        now: harness.context.clock().getTime(),
        sendMail: async (message) => {
          token = message.text.match(/token=([^\s]+)/)?.[1] ?? '';
        },
      },
      { email: EMAIL, consent: true, source: 'web' },
    );
    expect(token.length).toBeGreaterThan(16);
    expect(await confirmWaitlistEntry(harness.db, token, harness.context.clock().getTime())).toBe(true);
    expect(await confirmWaitlistEntry(harness.db, token, harness.context.clock().getTime())).toBe(false);
    const confirmedRows = await harness.db.select().from(waitlistEntries);
    const confirmed = confirmedRows[0];
    if (!confirmed) throw new Error('expected a waitlist row');
    expect(confirmed.status).toBe('confirmed');
    expect(confirmed.confirmedAt).not.toBeNull();
    expect(confirmed.confirmationToken).toBeNull();
    expect(await unsubscribeWaitlistEntry(harness.db, EMAIL, KEYS, harness.context.clock().getTime())).toBe(1);
    const unsubscribedRows = await harness.db.select().from(waitlistEntries);
    expect(unsubscribedRows[0]?.status).toBe('unsubscribed');
    const actions = (await harness.db.select().from(auditLogs)).map((entry) => entry.action);
    expect(actions).toContain('waitlist.confirm');
    expect(actions).toContain('waitlist.unsubscribe');
  });
});

describe('PRIV-4: export and erasure need the holder of the address', () => {
  it('exports only rows the blind index matches', async () => {
    const deps = { db: harness.db, keys: KEYS, now: harness.context.clock().getTime(), sendMail: async () => undefined };
    await submitWaitlistEntry(deps, { email: EMAIL, consent: true, source: 'web' });
    await submitWaitlistEntry(deps, { email: 'other@example.test', consent: true, source: 'web' });
    const rows = await exportWaitlistEntries(harness.db, EMAIL, KEYS);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.email).toBe(EMAIL);
    expect(await exportWaitlistEntries(harness.db, 'nobody@example.test', KEYS)).toHaveLength(0);
  });

  it('erases every row for the address and records the erasure', async () => {
    const deps = { db: harness.db, keys: KEYS, now: harness.context.clock().getTime(), sendMail: async () => undefined };
    await submitWaitlistEntry(deps, { email: EMAIL, consent: true, source: 'web' });
    const erased = await eraseWaitlistEntries(harness.db, EMAIL, KEYS);
    expect(erased).toBe(1);
    expect(await harness.db.select().from(waitlistEntries)).toHaveLength(0);
    const counts = await waitlistCounts(harness.db);
    expect(counts.pending).toBe(0);
    const actions = (await harness.db.select().from(auditLogs)).map((entry) => entry.action);
    expect(actions).toContain('waitlist.erase');
  });

  it('rejects an address that is not an email before touching the database', async () => {
    const deps = { db: harness.db, keys: KEYS, now: harness.context.clock().getTime(), sendMail: async () => undefined };
    await expect(submitWaitlistEntry(deps, { email: 'not-an-email', consent: true, source: 'web' })).rejects.toThrow();
    expect(await harness.db.select().from(waitlistEntries)).toHaveLength(0);
  });

  it('emails an erasure confirmation page and deletes only after explicit confirmation', async () => {
    const deps = { db: harness.db, keys: ROUTE_KEYS, now: harness.context.clock().getTime(), sendMail: async () => undefined };
    await submitWaitlistEntry(deps, { email: EMAIL, consent: true, source: 'web' });
    const { POST, GET, DELETE } = await loadRoute<{
      POST: (request: Request) => Promise<Response>;
      GET: (request: Request) => Promise<Response>;
      DELETE: (request: Request) => Promise<Response>;
    }>('@/app/api/waitlist/data/route');
    const { setMailer } = await import('@/lib/email');
    const messages: Array<{ to: string; text: string }> = [];
    setMailer({
      mode: 'local-mailbox',
      send: async (message) => {
        messages.push({ to: message.to, text: message.text });
        return { id: 'privacy-test-message', mode: 'local-mailbox', subject: message.subject };
      },
    });

    const requestResponse = await POST(new Request('http://localhost:3000/api/waitlist/data', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: EMAIL, action: 'erase' }),
    }));
    expect(requestResponse.status).toBe(202);
    expect(messages).toHaveLength(1);
    const confirmationUrl = messages[0]?.text.match(/https?:\/\/\S+/)?.[0] ?? '';
    expect(confirmationUrl).toContain('/privacy/my-data?confirm=erase&token=');
    const token = new URL(confirmationUrl).searchParams.get('token') ?? '';
    expect(token.length).toBeGreaterThanOrEqual(16);

    const unsafeGet = await GET(new Request('http://localhost:3000/api/waitlist/data?token=' + token));
    expect(unsafeGet.status).toBe(303);
    expect(unsafeGet.headers.get('location')).toBe(confirmationUrl);
    expect(await harness.db.select().from(waitlistEntries)).toHaveLength(1);

    const confirmed = await DELETE(new Request('http://localhost:3000/api/waitlist/data?token=' + token, { method: 'DELETE' }));
    expect(confirmed.status).toBe(200);
    expect(await confirmed.json()).toMatchObject({ ok: true, erased: 1 });
    expect(await harness.db.select().from(waitlistEntries)).toHaveLength(0);

    const replay = await DELETE(new Request('http://localhost:3000/api/waitlist/data?token=' + token, { method: 'DELETE' }));
    expect(replay.status).toBe(404);
  });

  it('never allows an export token to erase records', async () => {
    const deps = { db: harness.db, keys: ROUTE_KEYS, now: harness.context.clock().getTime(), sendMail: async () => undefined };
    await submitWaitlistEntry(deps, { email: EMAIL, consent: true, source: 'web' });
    const { POST, DELETE } = await loadRoute<{
      POST: (request: Request) => Promise<Response>;
      DELETE: (request: Request) => Promise<Response>;
    }>('@/app/api/waitlist/data/route');
    const { setMailer } = await import('@/lib/email');
    let exportUrl = '';
    setMailer({
      mode: 'local-mailbox',
      send: async (message) => {
        exportUrl = message.text.match(/https?:\/\/\S+/)?.[0] ?? '';
        return { id: 'privacy-test-message', mode: 'local-mailbox', subject: message.subject };
      },
    });

    await POST(new Request('http://localhost:3000/api/waitlist/data', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: EMAIL, action: 'export' }),
    }));
    const token = new URL(exportUrl).searchParams.get('token') ?? '';
    expect(token.length).toBeGreaterThanOrEqual(16);
    const rejected = await DELETE(new Request('http://localhost:3000/api/waitlist/data?token=' + token, { method: 'DELETE' }));
    expect(rejected.status).toBe(409);
    expect(await rejected.json()).toMatchObject({ error: { code: 'wrong_action' } });
    expect(await harness.db.select().from(waitlistEntries)).toHaveLength(1);
  });
});

describe('PRIV-3 route: signup, rate limit and no echo', () => {
  it('answers 202 with no address in the body and rate-limits after ten tries', async () => {
    const { POST } = await loadRoute<{ POST: (request: Request) => Promise<Response> }>('@/app/api/waitlist/route');
    const makeRequest = (index: number): Request =>
      new Request('http://localhost:3000/api/waitlist', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.9' },
        body: JSON.stringify({ email: 'reader' + String(index) + '@example.test', consent: true }),
      });
    const first = await POST(makeRequest(0));
    expect(first.status).toBe(202);
    const body = await first.text();
    expect(body).not.toContain('example.test');
    expect(body).toContain('pending');
    let limited = 0;
    for (let index = 1; index <= 11; index += 1) {
      const response = await POST(makeRequest(index));
      if (response.status === 429) limited += 1;
    }
    expect(limited).toBeGreaterThanOrEqual(1);
  });

  it('rejects a body without consent or with an invalid address', async () => {
    const { POST } = await loadRoute<{ POST: (request: Request) => Promise<Response> }>('@/app/api/waitlist/route');
    const noConsent = await POST(
      new Request('http://localhost:3000/api/waitlist', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.10' },
        body: JSON.stringify({ email: EMAIL }),
      }),
    );
    expect(noConsent.status).toBe(422);
    const badEmail = await POST(
      new Request('http://localhost:3000/api/waitlist', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.11' },
        body: JSON.stringify({ email: 'nope', consent: true }),
      }),
    );
    expect(badEmail.status).toBe(422);
    expect(await harness.db.select().from(waitlistEntries)).toHaveLength(0);
  });
});

describe('MED: media serving', () => {
  const bytes = new TextEncoder().encode('RIFF....WEBP');
  const objects = new Map<string, { bytes: Uint8Array; meta: BlobMetadata }>();

  beforeEach(async () => {
    objects.clear();
    await memoryBlob(objects).put('projects/atlas/cover.webp', bytes, 'image/webp');
  });

  function request(init: { headers?: Record<string, string> } = {}): Request {
    return new Request('http://localhost:3000/api/media/projects/atlas/cover.webp', { headers: init.headers ?? {} });
  }

  it('serves the stored bytes with the right type and an immutable cache', async () => {
    const response = await serveMedia({ key: 'projects/atlas/cover.webp', request: request(), blob: memoryBlob(objects) });
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('image/webp');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('etag')).toMatch(/^"[a-f0-9]+"$/);
    expect(response.headers.get('cache-control')).toContain('immutable');
    expect(new Uint8Array(await response.arrayBuffer()).byteLength).toBe(bytes.byteLength);
  });

  it.each(['exact', 'weak', 'list', 'wildcard'])('answers 304 for an %s If-None-Match validator', async (kind) => {
    const first = await serveMedia({ key: 'projects/atlas/cover.webp', request: request(), blob: memoryBlob(objects) });
    const etag = first.headers.get('etag') ?? '';
    const validator = kind === 'weak' ? 'W/' + etag : kind === 'list' ? '"stale", ' + etag : kind === 'wildcard' ? '*' : etag;
    const second = await serveMedia({ key: 'projects/atlas/cover.webp', request: request({ headers: { 'if-none-match': validator } }), blob: memoryBlob(objects) });
    expect(second.status).toBe(304);
  });

  it('serves a single byte range', async () => {
    const response = await serveMedia({
      key: 'projects/atlas/cover.webp',
      request: request({ headers: { range: 'bytes=0-3' } }),
      blob: memoryBlob(objects),
    });
    expect(response.status).toBe(206);
    expect(response.headers.get('content-range')).toBe('bytes 0-3/' + String(bytes.byteLength));
    expect(new Uint8Array(await response.arrayBuffer()).byteLength).toBe(4);
  });

  it('returns 416 for an unsatisfiable range and ignores unsupported multi-ranges', async () => {
    const unsatisfiable = await serveMedia({
      key: 'projects/atlas/cover.webp',
      request: request({ headers: { range: 'bytes=' + bytes.byteLength + '-' } }),
      blob: memoryBlob(objects),
    });
    expect(unsatisfiable.status).toBe(416);
    expect(unsatisfiable.headers.get('content-range')).toBe('bytes */' + String(bytes.byteLength));

    const multiRange = await serveMedia({
      key: 'projects/atlas/cover.webp',
      request: request({ headers: { range: 'bytes=0-1,3-4' } }),
      blob: memoryBlob(objects),
    });
    expect(multiRange.status).toBe(200);
    expect(new Uint8Array(await multiRange.arrayBuffer()).byteLength).toBe(bytes.byteLength);
  });

  it('clamps ranges beyond the stored representation', async () => {
    const response = await serveMedia({
      key: 'projects/atlas/cover.webp',
      request: request({ headers: { range: 'bytes=-' + String(bytes.byteLength + 10) } }),
      blob: memoryBlob(objects),
    });
    expect(response.status).toBe(206);
    expect(response.headers.get('content-range')).toBe('bytes 0-' + String(bytes.byteLength - 1) + '/' + String(bytes.byteLength));
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(bytes);
  });

  it('refuses traversal and unknown keys', async () => {
    const traversal = await serveMedia({ key: '../../etc/passwd', request: request(), blob: memoryBlob(objects) });
    expect(traversal.status).toBe(400);
    expect(((await traversal.json()) as { error: { code: string } }).error.code).toBe('invalid_media_key');
    const missing = await serveMedia({ key: 'projects/atlas/missing.webp', request: request(), blob: memoryBlob(objects) });
    expect(missing.status).toBe(404);
    const absolute = await serveMedia({ key: 'C:/Windows/win.ini', request: request(), blob: memoryBlob(objects) });
    expect(absolute.status).toBe(400);
  });

  it('sanitizes SVG bytes before delivery, ETag calculation and conditional requests', async () => {
    const key = 'projects/atlas/logo.svg';
    const sanitized = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#123456"/></svg>';
    const stored = ' \n' + sanitized + '\n ';
    const blob = memoryBlob(objects);
    await blob.put(key, new TextEncoder().encode(stored), 'image/svg+xml');

    const first = await serveMedia({ key, request: new Request('http://localhost:3000/api/media/' + key), blob });
    expect(first.status).toBe(200);
    expect(first.headers.get('content-type')).toBe('image/svg+xml');
    expect(first.headers.get('x-content-type-options')).toBe('nosniff');
    expect(first.headers.get('content-security-policy')).toBe("default-src 'none'; sandbox");
    expect(first.headers.get('etag')).toBe('"' + blobEtag(new TextEncoder().encode(sanitized)) + '"');
    expect(first.headers.get('content-length')).toBe(String(new TextEncoder().encode(sanitized).byteLength));
    expect(await first.text()).toBe(sanitized);

    const etag = '"' + blobEtag(new TextEncoder().encode(sanitized)) + '"';
    const conditional = await serveMedia({
      key,
      request: new Request('http://localhost:3000/api/media/' + key, { headers: { 'if-none-match': etag } }),
      blob,
    });
    expect(conditional.status).toBe(304);
    expect(conditional.headers.get('content-length')).toBeNull();

    const stale = await serveMedia({
      key,
      request: new Request('http://localhost:3000/api/media/' + key, { headers: { 'if-none-match': blobEtag(new TextEncoder().encode(stored)) } }),
      blob,
    });
    expect(stale.status).toBe(200);
  });

  it('calculates SVG ranges from the sanitized representation', async () => {
    const key = 'projects/atlas/range.svg';
    const sanitized = '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h64v64H0z"/></svg>';
    const blob = memoryBlob(objects);
    await blob.put(key, new TextEncoder().encode('\n' + sanitized + '\n'), 'image/svg+xml');

    const response = await serveMedia({
      key,
      request: new Request('http://localhost:3000/api/media/' + key, { headers: { range: 'bytes=0-14' } }),
      blob,
    });
    expect(response.status).toBe(206);
    expect(response.headers.get('content-range')).toBe('bytes 0-14/' + String(new TextEncoder().encode(sanitized).byteLength));
    expect(response.headers.get('content-length')).toBe('15');
    expect(await response.text()).toBe(sanitized.slice(0, 15));
  });

  it.each([
    '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>',
    '<svg xmlns="http://www.w3.org/2000/svg"><image href="https://evil.example/logo.png"/></svg>',
    '<html><body>not an SVG</body></html>',
  ])('rejects hostile SVG bytes with a problem response: %s', async (svg) => {
    const key = 'projects/atlas/hostile.svg';
    const blob = memoryBlob(objects);
    await blob.put(key, new TextEncoder().encode(svg), 'image/svg+xml');

    const response = await serveMedia({ key, request: new Request('http://localhost:3000/api/media/' + key), blob });
    expect(response.status).toBe(422);
    expect(response.headers.get('content-type')).toBe('application/problem+json');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('content-security-policy')).toBe("default-src 'none'; sandbox");
    const body = await response.text();
    expect(body).not.toContain('alert(1)');
    expect((JSON.parse(body) as { error: { code: string } }).error.code).toBe('unsafe_svg');
  });

  it('rejects invalid UTF-8 SVG bytes', async () => {
    const key = 'projects/atlas/invalid.svg';
    const blob = memoryBlob(objects);
    await blob.put(key, new Uint8Array([0xff, 0xfe, 0x80]), 'image/svg+xml');

    const response = await serveMedia({ key, request: new Request('http://localhost:3000/api/media/' + key), blob });
    expect(response.status).toBe(422);
    expect(response.headers.get('content-type')).toBe('application/problem+json');
    expect(((await response.json()) as { error: { code: string } }).error.code).toBe('unsafe_svg');
  });
});


describe('MED-3, MED-4, MED-5: media registration, deduplication and reference tracking', () => {
  it('[MED-3] requires alt_text and bounded focal coordinates', async () => {
    const { registerMediaAsset } = await import('@/lib/services/media');
    const bytes = new TextEncoder().encode('fake-image-bytes');

    await expect(
      registerMediaAsset(harness.context, {
        filename: 'img.png',
        contentType: 'image/png',
        bytes,
        altText: '',
      }),
    ).rejects.toThrow('alt_text');

    await expect(
      registerMediaAsset(harness.context, {
        filename: 'img.png',
        contentType: 'image/png',
        bytes,
        altText: 'A descriptive label',
        focalX: 1.5,
      }),
    ).rejects.toThrow('focal_x and focal_y');
  });

  it('[MED-4] deduplicates identical byte payloads by SHA-256 content hash', async () => {
    const { registerMediaAsset } = await import('@/lib/services/media');
    const bytes = new TextEncoder().encode('identical-media-payload-for-dedup');

    const first = await registerMediaAsset(harness.context, {
      filename: 'first.png',
      contentType: 'image/png',
      bytes,
      altText: 'First upload',
    });
    expect(first.deduplicated).toBe(false);

    const second = await registerMediaAsset(harness.context, {
      filename: 'second.png',
      contentType: 'image/png',
      bytes,
      altText: 'Second upload with same bytes',
    });
    expect(second.deduplicated).toBe(true);
    expect(second.asset.id).toBe(first.asset.id);
  });

  it('[MED-5] prevents deletion of media assets referenced by projects', async () => {
    const { registerMediaAsset, deleteMediaAsset } = await import('@/lib/services/media');
    const { projects } = await import('@/lib/db/schema');
    const bytes = new TextEncoder().encode('logo-bytes-referenced');

    const uploaded = await registerMediaAsset(harness.context, {
      filename: 'logo.png',
      contentType: 'image/png',
      bytes,
      altText: 'Project Logo',
    });

    // Create project referencing this logo
    await harness.db.insert(projects).values({
      id: 'proj-with-logo',
      slug: 'proj-with-logo',
      name: 'Project With Logo',
      tagline: 'Has logo',
      summary: 'Summary',
      logoAssetId: uploaded.asset.id,
      createdAt: harness.context.clock().getTime(),
      updatedAt: harness.context.clock().getTime(),
    });

    // Attempt deletion must throw conflict error
    await expect(deleteMediaAsset(harness.context, uploaded.asset.id)).rejects.toThrow('referenced by project');

    // Remove reference then deletion succeeds
    const { eq } = await import('drizzle-orm');
    await harness.db.update(projects).set({ logoAssetId: null }).where(eq(projects.id, 'proj-with-logo'));
    await expect(deleteMediaAsset(harness.context, uploaded.asset.id)).resolves.not.toThrow();
  });
});

describe('OPS-1 and PRIV-2: health and anonymous counters', () => {
  it('reports ok with build information and the migration ledger', async () => {
    const report = await checkHealth({ handle: harness.handle });
    expect(report.status).toBe('ok');
    expect(report.checks.database.ok).toBe(true);
    expect(report.checks.migrations.applied).toBeGreaterThan(0);
    expect(report.checks.migrations.pending).toBe(0);
    expect(report.build.version.length).toBeGreaterThan(0);
    expect(report.build.node).toBe(process.version);
    expect(report.checkedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it('reports down rather than pretending when the database cannot answer', async () => {
    const closed = harness.handle;
    closed.close();
    const report = await checkHealth({ handle: closed });
    expect(report.status).toBe('down');
    expect(report.checks.database.ok).toBe(false);
    expect(report.checks.database.error?.length).toBeGreaterThan(0);
  });

  it('counts pageviews into a daily rollup with no visitor identity', async () => {
    const now = harness.context.clock().getTime();
    await recordPageview(harness.db, { path: '/projects/atlas', day: dayKey(now), now });
    await recordPageview(harness.db, { path: '/projects/atlas', day: dayKey(now), now });
    const rollups = await harness.db.select().from(analyticsRollups);
    expect(rollups).toHaveLength(1);
    expect(rollups[0]?.pageviews).toBe(2);
    expect(rollups[0]?.uniqueVisitors).toBe(0);
    expect(rollups[0]?.referrersJson).toBe('{}');
    expect(rollups[0]?.countriesJson).toBe('{}');
    const counters = await pulseCounters(harness.db, now);
    expect(counters.pageviews7d).toBe(2);
    expect(counters.visitors7d).toBe(0);
    expect(Object.keys(counters).sort()).toEqual([
      'ctaClicks7d',
      'days',
      'pageviews7d',
      'projectsPublished',
      'releasesPublished',
      'visitors7d',
      'waitlistConfirmed',
    ]);
  });

  it('counts only published projects and releases in the public pulse', async () => {
    const { projects, projectReleases } = await import('@/lib/db/schema');
    const now = harness.context.clock().getTime();
    const baseline = await pulseCounters(harness.db, now);
    const rows = [
      { id: 'pulse-public', visibility: 'public', publishedAt: now, deletedAt: null },
      { id: 'pulse-private', visibility: 'private', publishedAt: now, deletedAt: null },
      { id: 'pulse-unpublished', visibility: 'public', publishedAt: null, deletedAt: null },
      { id: 'pulse-deleted', visibility: 'public', publishedAt: now, deletedAt: now },
    ] as const;
    for (const row of rows) {
      await harness.db.insert(projects).values({
        id: row.id,
        slug: row.id,
        name: row.id,
        tagline: row.id,
        summary: row.id,
        visibility: row.visibility,
        publishedAt: row.publishedAt,
        deletedAt: row.deletedAt,
        createdAt: now,
        updatedAt: now,
      });
    }
    const releases = [
      { id: 'pulse-release-public', projectId: 'pulse-public', isPublished: true },
      { id: 'pulse-release-draft', projectId: 'pulse-public', isPublished: false },
      { id: 'pulse-release-private', projectId: 'pulse-private', isPublished: true },
      { id: 'pulse-release-unpublished', projectId: 'pulse-unpublished', isPublished: true },
      { id: 'pulse-release-deleted', projectId: 'pulse-deleted', isPublished: true },
    ] as const;
    for (const release of releases) {
      await harness.db.insert(projectReleases).values({
        id: release.id,
        projectId: release.projectId,
        version: release.id,
        title: release.id,
        isPublished: release.isPublished,
        releasedAt: now,
        createdAt: now,
        updatedAt: now,
      });
    }

    const counters = await pulseCounters(harness.db, now);
    expect(counters.projectsPublished - baseline.projectsPublished).toBe(1);
    expect(counters.releasesPublished - baseline.releasesPublished).toBe(1);
  });

  it('serves pulse and search-index without leaking private fields', async () => {
    const pulse = await loadRoute<{ GET: (request: Request) => Promise<Response> }>('@/app/api/pulse/route');
    const response = await pulse.GET(new Request('http://localhost:3000/api/pulse'));
    expect(response.status).toBe(200);
    const body = (await response.json()) as Record<string, unknown>;
    expect(JSON.stringify(body)).not.toContain('@example.test');
    expect(body).not.toHaveProperty('referrers');
    expect(buildOpenApiDocument()).toBeTruthy();
    const search = await loadRoute<{ GET: (request: Request) => Promise<Response> }>('@/app/api/search-index/route');
    const index = await search.GET(new Request('http://localhost:3000/api/search-index'));
    expect(index.status).toBe(200);
    const payload = (await index.json()) as { ok: boolean; documents: { haystack: string }[] };
    expect(payload.ok).toBe(true);
    for (const document of payload.documents) expect(document.haystack).toBe(document.haystack.toLowerCase());
    expect(index.headers.get('etag')).toBeTruthy();
  });

  it('accepts a telemetry pageview and refuses a hostile path', async () => {
    const telemetry = await loadRoute<{ POST: (request: Request) => Promise<Response> }>('@/app/api/telemetry/route');
    const accepted = await telemetry.POST(
      new Request('http://localhost:3000/api/telemetry', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ path: '/projects/atlas' }),
      }),
    );
    expect(accepted.status).toBe(204);
    const refused = await telemetry.POST(
      new Request('http://localhost:3000/api/telemetry', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ path: '/<script>alert(1)</script>' }),
      }),
    );
    expect(refused.status).toBe(422);
    const rows = await harness.db.select().from(analyticsRollups);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.path).toBe('/projects/atlas');
  });

  it('writes audit rows for waitlist lifecycle events only', async () => {
    const actions = (await harness.db.select().from(auditLogs)).map((entry) => entry.action);
    expect(actions.filter((action) => action.startsWith('waitlist.'))).toEqual([]);
  });
});
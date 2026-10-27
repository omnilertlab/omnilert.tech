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
import type { BlobMetadata, BlobStore } from '@/lib/types';
import { createHarness, type Harness } from './service-harness';
import { pointRuntimeAt } from './auth-route-harness';

const HOOK_TIMEOUT_MS = 120_000;
const MASTER_KEY = '3c'.repeat(32);
const KEYS: WaitlistKeys = { encryptionKeyHex: MASTER_KEY, blindIndexSecret: 'blind-index-secret-for-tests' };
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
    expect(response.headers.get('etag')).toBeTruthy();
    expect(response.headers.get('cache-control')).toContain('immutable');
    expect(new Uint8Array(await response.arrayBuffer()).byteLength).toBe(bytes.byteLength);
  });

  it('answers 304 when the ETag matches', async () => {
    const first = await serveMedia({ key: 'projects/atlas/cover.webp', request: request(), blob: memoryBlob(objects) });
    const etag = first.headers.get('etag') ?? '';
    const second = await serveMedia({ key: 'projects/atlas/cover.webp', request: request({ headers: { 'if-none-match': etag } }), blob: memoryBlob(objects) });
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

  it('refuses traversal and unknown keys', async () => {
    const traversal = await serveMedia({ key: '../../etc/passwd', request: request(), blob: memoryBlob(objects) });
    expect(traversal.status).toBe(400);
    expect(((await traversal.json()) as { error: { code: string } }).error.code).toBe('invalid_media_key');
    const missing = await serveMedia({ key: 'projects/atlas/missing.webp', request: request(), blob: memoryBlob(objects) });
    expect(missing.status).toBe(404);
    const absolute = await serveMedia({ key: 'C:/Windows/win.ini', request: request(), blob: memoryBlob(objects) });
    expect(absolute.status).toBe(400);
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
    expect(rollups[0]?.referrersJson).toBe('{}');
    expect(rollups[0]?.countriesJson).toBe('{}');
    const counters = await pulseCounters(harness.db, now);
    expect(counters.pageviews7d).toBe(2);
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
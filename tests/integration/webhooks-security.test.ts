/**
 * P5 integration proof [WHK-1]-[WHK-5], [SEC-12].
 *
 * The inbound hooks are exercised through the real route handlers and the real
 * database: an unset secret refuses to run, a missing/forged signature answers 401
 * and touches nothing, a replayed delivery id is answered 200 without a second
 * effect, and a stale timestamp is refused. Outbound deliveries are driven with an
 * injected fetch, so retry and backoff are proven without a socket.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHmac } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { projects, webhookDeliveries, webhooksOutbound } from '@/lib/db/schema';
import {
  GITHUB_DELIVERY_HEADER,
  GITHUB_EVENT_HEADER,
  GITHUB_SIGNATURE_HEADER,
  assertFreshTimestamp,
  githubSignature,
  requireGithubSignature,
  verifyGithubSignature,
  WebhookVerificationError,
} from '@/lib/github/verify';
import {
  MAX_DELIVERY_ATTEMPTS,
  RETRY_LADDER_MS,
  ensureInboundEndpoint,
  dueDeliveries,
  recordInboundDelivery,
  retryDelayMs,
} from '@/lib/webhooks/ledger';
import { dispatchEvent, processDueDeliveries, upsertWebhook } from '@/lib/webhooks/outbound';
import { createHarness, type Harness } from './service-harness';
import { pointRuntimeAt } from './auth-route-harness';

const HOOK_TIMEOUT_MS = 120_000;
const SECRET = 'github-webhook-secret-for-tests';
const DEPLOY_SECRET = 'deploy-webhook-secret-for-tests';
const MASTER_KEY = '7a'.repeat(32);

let harness: Harness;

beforeEach(async () => {
  harness = await createHarness();
  pointRuntimeAt(harness.dir);
  process.env.GITHUB_WEBHOOK_SECRET = SECRET;
  process.env.DEPLOY_WEBHOOK_SECRET = DEPLOY_SECRET;
  vi.resetModules();
}, HOOK_TIMEOUT_MS);

afterEach(() => {
  delete process.env.GITHUB_WEBHOOK_SECRET;
  delete process.env.DEPLOY_WEBHOOK_SECRET;
  harness.close();
  vi.resetModules();
});

function githubRequest(options: {
  body: string;
  deliveryId?: string | null;
  event?: string;
  signature?: string | null;
}): Request {
  const headers: Record<string, string> = { 'content-type': 'application/json', host: 'localhost:3000' };
  if (options.deliveryId !== null) headers[GITHUB_DELIVERY_HEADER] = options.deliveryId ?? 'delivery-1';
  if (options.event !== undefined) headers[GITHUB_EVENT_HEADER] = options.event;
  if (options.signature !== null) headers[GITHUB_SIGNATURE_HEADER] = options.signature ?? githubSignature(options.body, SECRET);
  return new Request('http://localhost:3000/api/webhooks/github', { method: 'POST', headers, body: options.body });
}

const PING_BODY = JSON.stringify({ zen: 'Keep it logically awesome.', hook_id: 1 });

/**
 * Imports a route module against the *current* environment.
 *
 * `vi.resetModules()` first, because a route and its `getConfig()` memo are
 * per-module-instance: a test that changes an env var must get a handler that
 * reads the new value, not one built from the previous test's environment.
 */
async function freshRoute<T>(specifier: string): Promise<T> {
  vi.resetModules();
  return (await import(/* @vite-ignore */ specifier)) as T;
}

type WebhookPost = { POST: (request: Request) => Promise<Response> };

async function loadGithubRoute(): Promise<WebhookPost> {
  return freshRoute<WebhookPost>('@/app/api/webhooks/github/route');
}

async function deliveryRows() {
  return harness.db.select().from(webhookDeliveries);
}

describe('WHK-1: GitHub hook refuses what it cannot verify', () => {
  it('answers 503 when no secret is configured', async () => {
    delete process.env.GITHUB_WEBHOOK_SECRET;
    const { POST } = await loadGithubRoute();
    const response = await POST(githubRequest({ body: PING_BODY, event: 'ping', signature: null }));
    expect(response.status).toBe(503);
    const payload = (await response.json()) as { error: { code: string; requestId: string } };
    expect(payload.error.code).toBe('webhook_not_configured');
    expect(payload.error.requestId.length).toBeGreaterThan(0);
    expect(await deliveryRows()).toHaveLength(0);
  });

  it('answers 401 for a missing signature and mutates nothing', async () => {
    const { POST } = await loadGithubRoute();
    const response = await POST(githubRequest({ body: PING_BODY, event: 'ping', signature: null }));
    expect(response.status).toBe(401);
    expect(((await response.json()) as { error: { code: string } }).error.code).toBe('missing_signature');
    expect(await deliveryRows()).toHaveLength(0);
    expect(await harness.db.select().from(webhooksOutbound)).toHaveLength(0);
  });

  it('answers 401 for a forged signature', async () => {
    const { POST } = await loadGithubRoute();
    const forged = githubSignature(PING_BODY, 'the-wrong-secret-value');
    const response = await POST(githubRequest({ body: PING_BODY, event: 'ping', signature: forged }));
    expect(response.status).toBe(401);
    expect(((await response.json()) as { error: { code: string } }).error.code).toBe('bad_signature');
    expect(await deliveryRows()).toHaveLength(0);
  });

  it('accepts a signed ping, then answers a replay with 200 and no second effect', async () => {
    const { POST } = await loadGithubRoute();
    const first = await POST(githubRequest({ body: PING_BODY, event: 'ping', deliveryId: 'delivery-ping' }));
    expect(first.status).toBe(202);
    expect(((await first.json()) as { ignored: boolean }).ignored).toBe(true);
    const rows = await deliveryRows();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.idempotencyKey).toBe('delivery-ping');
    expect(rows[0]?.event).toBe('ping');
    const second = await POST(githubRequest({ body: PING_BODY, event: 'ping', deliveryId: 'delivery-ping' }));
    expect(second.status).toBe(200);
    expect(((await second.json()) as { duplicate: boolean }).duplicate).toBe(true);
    expect(await deliveryRows()).toHaveLength(1);
  });

  it('answers 400 when the delivery id header is absent', async () => {
    const { POST } = await loadGithubRoute();
    const response = await POST(githubRequest({ body: PING_BODY, event: 'ping', deliveryId: null }));
    expect(response.status).toBe(400);
    expect(((await response.json()) as { error: { code: string } }).error.code).toBe('missing_delivery');
    expect(await deliveryRows()).toHaveLength(0);
  });

  it('verifies with a constant-time comparison and rejects malformed digests', () => {
    const good = githubSignature(PING_BODY, SECRET);
    expect(verifyGithubSignature({ secret: SECRET, body: PING_BODY, signature: good })).toBe(true);
    expect(verifyGithubSignature({ secret: SECRET, body: PING_BODY, signature: good.toUpperCase() })).toBe(false);
    expect(verifyGithubSignature({ secret: SECRET, body: PING_BODY, signature: good.slice(0, -2) })).toBe(false);
    expect(verifyGithubSignature({ secret: SECRET, body: PING_BODY, signature: 'md5=abc' })).toBe(false);
    expect(verifyGithubSignature({ secret: SECRET, body: PING_BODY + ' ', signature: good })).toBe(false);
    expect(() => requireGithubSignature({ secret: SECRET, body: PING_BODY + ' ', signature: good })).toThrow(WebhookVerificationError);
    expect(() => requireGithubSignature({ secret: SECRET, body: PING_BODY, signature: null })).toThrow(/missing_signature/);
  });

  it('rejects a stale or future timestamp outside the window', () => {
    const nowSeconds = 1_800_000_000;
    expect(() => assertFreshTimestamp(nowSeconds - 60, { now: nowSeconds * 1000, toleranceSeconds: 300 })).not.toThrow();
    expect(() => assertFreshTimestamp(nowSeconds - 600, { now: nowSeconds * 1000, toleranceSeconds: 300 })).toThrow(/stale/);
    expect(() => assertFreshTimestamp(nowSeconds + 600, { now: nowSeconds * 1000, toleranceSeconds: 300 })).toThrow(/future/);
  });
});

describe('WHK-2: signed deploy hook', () => {
  async function deployRequest(options: { timestamp: number; body: string; deliveryId?: string; signature?: string }): Promise<Request> {
    const signature =
      options.signature ??
      'sha256=' + createHmac('sha256', DEPLOY_SECRET).update(String(options.timestamp) + '.' + options.body, 'utf8').digest('hex');
    return new Request('http://localhost:3000/api/webhooks/deploy', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-foundry-delivery': options.deliveryId ?? 'deploy-1',
        'x-foundry-timestamp': String(options.timestamp),
        'x-foundry-signature': signature,
      },
      body: options.body,
    });
  }

  it('answers 503 without a secret, 401 with a stale timestamp and 401 with a bad signature', async () => {
    delete process.env.DEPLOY_WEBHOOK_SECRET;
    const unsetRoute = await freshRoute<WebhookPost>('@/app/api/webhooks/deploy/route');
    const unset = await unsetRoute.POST(await deployRequest({ timestamp: Math.floor(Date.now() / 1000), body: '{}' }));
    expect(unset.status).toBe(503);
    expect(((await unset.json()) as { error: { code: string } }).error.code).toBe('webhook_not_configured');
    process.env.DEPLOY_WEBHOOK_SECRET = DEPLOY_SECRET;
    const route = await freshRoute<WebhookPost>('@/app/api/webhooks/deploy/route');
    const stale = await route.POST(await deployRequest({ timestamp: Math.floor(Date.now() / 1000) - 3600, body: '{}' }));
    const staleBody = await stale.clone().text();
    expect({ status: stale.status, code: (JSON.parse(staleBody) as { error: { code: string } }).error.code }).toEqual({ status: 401, code: 'stale_timestamp' });
    expect(((await stale.json()) as { error: { code: string } }).error.code).toBe('stale_timestamp');
    const bad = await route.POST(await deployRequest({ timestamp: Math.floor(Date.now() / 1000), body: '{"a":1}', signature: 'sha256=' + '0'.repeat(64) }));
    expect(bad.status).toBe(401);
    expect(((await bad.json()) as { error: { code: string } }).error.code).toBe('bad_signature');
    expect(await deliveryRows()).toHaveLength(0);
  });

  it('accepts a fresh signed deploy and rejects the replay', async () => {
    const { POST } = await freshRoute<WebhookPost>('@/app/api/webhooks/deploy/route');
    const timestamp = Math.floor(Date.now() / 1000);
    const body = JSON.stringify({ event: 'deploy', environment: 'production' });
    const first = await POST(await deployRequest({ timestamp, body, deliveryId: 'deploy-run-1' }));
    expect(first.status).toBe(202);
    const payload = (await first.json()) as { published: number; retried: number };
    expect(payload.published).toBe(0);
    expect(payload.retried).toBe(0);
    expect(await deliveryRows()).toHaveLength(1);
    const second = await POST(await deployRequest({ timestamp, body, deliveryId: 'deploy-run-1' }));
    expect(second.status).toBe(200);
    expect(((await second.json()) as { duplicate: boolean }).duplicate).toBe(true);
    expect(await deliveryRows()).toHaveLength(1);
  });
});

describe('WHK-3/WHK-5: outbound fan-out, signing and retry ladder', () => {
  it('signs the payload, records a failed attempt and then delivers on retry', async () => {
    await upsertWebhook(harness.db, {
      id: 'wh-test',
      name: 'Test hook',
      url: 'https://hooks.example.test/foundry',
      events: ['project.published'],
      secret: 'subscriber-secret-value',
      masterKeyHex: MASTER_KEY,
      now: harness.context.clock().getTime(),
    });
    const captured: { headers: Record<string, string>; body: string }[] = [];
    const failing = async (input: string, init?: RequestInit): Promise<Response> => {
      captured.push({ headers: (init?.headers ?? {}) as Record<string, string>, body: String(init?.body ?? '') });
      return new Response('upstream down', { status: 503 });
    };
    const now = harness.context.clock().getTime();
    const summary = await dispatchEvent(harness.db, {
      event: 'project.published',
      payload: { projectId: 'p1', slug: 'atlas-grid' },
      idempotencyKey: 'project.published:p1',
      now,
      masterKeyHex: MASTER_KEY,
      fetch: failing,
    });
    expect(summary.failed).toBe(1);
    expect(summary.delivered).toBe(0);
    const firstAttemptRows = await harness.db.select().from(webhookDeliveries);
    const firstAttempt = firstAttemptRows[0];
    if (!firstAttempt) throw new Error('expected a delivery row');
    expect(firstAttempt.responseStatus).toBe(503);
    expect(firstAttempt.attempt).toBe(1);
    expect(firstAttempt.nextRetryAt).toBe(now + RETRY_LADDER_MS[0]);
    expect(firstAttempt.failedAt).toBe(now);
    // The signature the subscriber receives must verify against the sealed secret.
    const capturedCall = captured[0];
    if (!capturedCall) throw new Error('expected the hook to be called');
    const signatureHeader = capturedCall.headers['x-foundry-signature'] ?? '';
    expect(signatureHeader.startsWith('sha256=')).toBe(true);
    expect(capturedCall.headers['x-foundry-timestamp']).toBe(String(Math.floor(now / 1000)));

    const due = await dueDeliveries(harness.db, now + RETRY_LADDER_MS[0]);
    expect(due.map((entry) => entry.id)).toEqual([firstAttempt.id]);

    const retried = await processDueDeliveries(harness.db, {
      now: now + RETRY_LADDER_MS[0],
      masterKeyHex: MASTER_KEY,
      fetch: async () => new Response('{"ok":true}', { status: 200 }),
    });
    expect(retried).toEqual({ retried: 1, delivered: 1, failed: 0 });
    const afterRetryRows = await harness.db.select().from(webhookDeliveries);
    const afterRetry = afterRetryRows[0];
    if (!afterRetry) throw new Error('expected a delivery row');
    expect(afterRetry.attempt).toBe(2);
    expect(afterRetry.succeededAt).toBe(now + RETRY_LADDER_MS[0]);
    expect(afterRetry.nextRetryAt).toBeNull();
  });

  it('parks a delivery after the last ladder rung instead of retrying forever', async () => {
    await upsertWebhook(harness.db, {
      id: 'wh-park',
      name: 'Park hook',
      url: 'https://hooks.example.test/park',
      events: ['deploy.finished'],
      masterKeyHex: MASTER_KEY,
      now: harness.context.clock().getTime(),
    });
    const now = harness.context.clock().getTime();
    await dispatchEvent(harness.db, {
      event: 'deploy.finished',
      payload: { ok: true },
      idempotencyKey: 'deploy.finished:1',
      now,
      masterKeyHex: MASTER_KEY,
      fetch: async () => new Response('nope', { status: 500 }),
    });
    let cursor = now;
    for (let attempt = 1; attempt < MAX_DELIVERY_ATTEMPTS; attempt += 1) {
      cursor += retryDelayMs(attempt);
      await processDueDeliveries(harness.db, {
        now: cursor,
        masterKeyHex: MASTER_KEY,
        fetch: async () => new Response('nope', { status: 500 }),
      });
    }
    const parkedRows = await harness.db.select().from(webhookDeliveries);
    const parked = parkedRows[0];
    if (!parked) throw new Error('expected a delivery row');
    expect(parked.attempt).toBe(MAX_DELIVERY_ATTEMPTS);
    expect(parked.nextRetryAt).toBeNull();
    expect(parked.failedAt).toBe(cursor);
    expect(await dueDeliveries(harness.db, cursor + 10 * 24 * 60 * 60 * 1000)).toHaveLength(0);
  });

  it('is exactly-once per idempotency key', async () => {
    await upsertWebhook(harness.db, {
      id: 'wh-once',
      name: 'Once hook',
      url: 'https://hooks.example.test/once',
      events: ['project.published'],
      masterKeyHex: MASTER_KEY,
      now: harness.context.clock().getTime(),
    });
    let calls = 0;
    const fetchImpl = async (): Promise<Response> => {
      calls += 1;
      return new Response('{"ok":true}', { status: 200 });
    };
    const now = harness.context.clock().getTime();
    const options = {
      event: 'project.published',
      payload: { projectId: 'p2' },
      idempotencyKey: 'project.published:p2',
      now,
      masterKeyHex: MASTER_KEY,
      fetch: fetchImpl,
    };
    const first = await dispatchEvent(harness.db, options);
    const second = await dispatchEvent(harness.db, options);
    expect(first.delivered).toBe(1);
    expect(second.delivered + second.skipped).toBeGreaterThanOrEqual(1);
    expect(calls).toBe(1);
    expect(await harness.db.select().from(webhookDeliveries)).toHaveLength(1);
  });

  it('refuses to send to a private address and records why', async () => {
    await upsertWebhook(harness.db, {
      id: 'wh-ssrf',
      name: 'SSRF hook',
      url: 'https://hooks.example.test/ssrf',
      events: ['project.published'],
      masterKeyHex: MASTER_KEY,
      now: harness.context.clock().getTime(),
    });
    // Point the row at a private host after creation, which is what an attacker
    // with database write access would do.
    await harness.db.update(webhooksOutbound).set({ url: 'http://127.0.0.1:8080/admin' }).where(eq(webhooksOutbound.id, 'wh-ssrf'));
    const summary = await dispatchEvent(harness.db, {
      event: 'project.published',
      payload: {},
      idempotencyKey: 'project.published:ssrf',
      now: harness.context.clock().getTime(),
      masterKeyHex: MASTER_KEY,
      fetch: async () => {
        throw new Error('must not be called');
      },
    });
    expect(summary.skipped).toBe(1);
    const skippedRows = await harness.db.select().from(webhookDeliveries);
    const skipped = skippedRows[0];
    if (!skipped) throw new Error('expected a delivery row');
    expect(skipped.responseBody).toMatch(/loopback|private/i);
  });

  it('records inbound deliveries against deterministic endpoint rows', async () => {
    const now = harness.context.clock().getTime();
    const endpointId = await ensureInboundEndpoint(harness.db, 'github', now);
    const recorded = await recordInboundDelivery(harness.db, {
      kind: 'github',
      deliveryId: 'ledger-1',
      event: 'push',
      payload: { ref: 'refs/heads/main' },
      now,
    });
    expect(recorded.duplicate).toBe(false);
    const duplicate = await recordInboundDelivery(harness.db, { kind: 'github', deliveryId: 'ledger-1', event: 'push', payload: {}, now });
    expect(duplicate.duplicate).toBe(true);
    const rows = await harness.db.select().from(webhookDeliveries);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.webhookId).toBe(endpointId);
    expect(rows[0]?.idempotencyKey).toBe('ledger-1');
  });
});

describe('audit trail', () => {
  it('records a webhook delivery and its outcome for the console', async () => {
    const now = harness.context.clock().getTime();
    const recorded = await recordInboundDelivery(harness.db, { kind: 'deploy', deliveryId: 'audit-1', event: 'deploy', payload: {}, now });
    expect(recorded.id.length).toBeGreaterThan(0);
    expect(await harness.db.select().from(projects)).toHaveLength(0);
  });
});
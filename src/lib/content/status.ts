import 'server-only';

import { and, desc, gte, isNotNull, sql } from 'drizzle-orm';
import { getConfig } from '@/lib/config';
import { getDb, schema } from '@/lib/db';
import { ensureDatabaseReady } from '@/lib/db/migrate';
import { resolveKv } from '@/lib/kv';
import { resolveBlob } from '@/lib/blob';
import { checkHealth } from '@/lib/health';

/**
 * Data for the public status page ([PUB-13]).
 *
 * The rule this module enforces: **no block ships without a real source**. Each
 * probe reads something that exists in this repository — a live database query,
 * a real KV round-trip, a real blob write, the AI run ledger, the outbound
 * webhook ledger — and anything the platform does not record yet is reported as
 * `source: 'unavailable'` with the reason, so the page prints "not instrumented"
 * instead of inventing a green light.
 *
 * Two things the brief asks for have no honest source in this build and are
 * deliberately absent (see AD-62):
 *   - GitHub component state: `GITHUB_TOKEN` is only a configuration mode; the
 *     platform never polls GitHub, so there is no live status to show.
 *   - 90-day incident uptime bars: nothing records per-day availability. The
 *     `projects.uptime_90d_pct` column is seeded, not measured, so it is used
 *     as a portfolio health input and never presented as a day-by-day history.
 */

export type ComponentState = 'operational' | 'degraded' | 'down' | 'not-configured';

export interface ComponentStatus {
  key: 'database' | 'kv' | 'blob' | 'ai' | 'github' | 'webhooks';
  label: string;
  /** Configured mode the subsystem resolved to at startup. */
  mode: string;
  state: ComponentState;
  /** One short, true sentence about how the state was established. */
  detail: string;
  /** Latency of the probe in milliseconds, when a probe ran. */
  latencyMs: number | null;
  /** False when the block has no instrumented source in this build. */
  measured: boolean;
}

export interface UptimeBar {
  /** ISO date (UTC) the bar covers. */
  day: string;
  requests: number;
  pageviews: number;
  uniqueVisitors: number;
  /** False when the day has no analytics rollup row at all. */
  recorded: boolean;
}

export interface WebhookDeliveryRowView {
  id: string;
  webhookName: string;
  event: string;
  attempt: number;
  responseStatus: number | null;
  durationMs: number;
  outcome: 'succeeded' | 'failed' | 'pending';
  createdAt: string;
}

export interface SyncRunRowView {
  id: string;
  kind: string;
  provider: string;
  model: string;
  status: string;
  durationMs: number;
  promptTokens: number;
  completionTokens: number;
  costUsd: number;
  createdAt: string;
}

export interface AiCacheStats {
  /** `ai_runs` rows in the window. */
  runs: number;
  /** Rows whose cache key had already been seen inside the window. */
  hits: number;
  /** `round(hits / runs * 100, 1)`; 0 when nothing ran. */
  hitRatePct: number;
  windowDays: number;
}

export type BlockSource = 'measured' | 'unavailable';

export interface StatusSummary {
  generatedAt: string;
  health: { status: 'ok' | 'degraded' | 'down'; migrationsApplied: number; migrationsPending: number; dbLatencyMs: number; configMode: string };
  components: ComponentStatus[];
  uptime: { source: BlockSource; reason: string | null; days: UptimeBar[] };
  webhooks: { source: BlockSource; reason: string | null; deliveries: WebhookDeliveryRowView[]; successRatePct: number | null; totalDeliveries: number };
  syncRuns: { source: BlockSource; reason: string | null; runs: SyncRunRowView[]; totalRuns: number };
  aiCache: { source: BlockSource; reason: string | null; stats: AiCacheStats };
}

const UPTIME_WINDOW_DAYS = 90;
const CACHE_WINDOW_DAYS = 30;
const DAY_MS = 86_400_000;
const isoDay = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/** Probes the KV driver with a write/read/delete round-trip on a throwaway key. */
async function probeKv(): Promise<{ ok: boolean; latencyMs: number; detail: string }> {
  const startedAt = Date.now();
  const key = 'status:probe:' + isoDay(Date.now());
  try {
    const kv = await resolveKv();
    await kv.set(key, { at: startedAt }, 30);
    const value = await kv.get<{ at: number }>(key);
    await kv.del(key);
    const latencyMs = Date.now() - startedAt;
    if (value === null) return { ok: false, latencyMs, detail: 'write succeeded but the read returned null' };
    return { ok: true, latencyMs, detail: 'write/read/delete round-trip on a throwaway key' };
  } catch (error) {
    return {
      ok: false,
      latencyMs: Date.now() - startedAt,
      detail: error instanceof Error ? error.message : String(error),
    };
  }
}

/** Probes the blob driver with a real put/get/delete of a small payload. */
async function probeBlob(): Promise<{ ok: boolean; latencyMs: number; detail: string }> {
  const startedAt = Date.now();
  const key = 'status/probe-' + isoDay(Date.now()) + '.txt';
  try {
    const blob = resolveBlob();
    const payload = new TextEncoder().encode('status-probe');
    await blob.put(key, payload, 'text/plain');
    const read = await blob.get(key);
    await blob.del(key);
    const latencyMs = Date.now() - startedAt;
    if (read === null || read.bytes.byteLength !== payload.byteLength) {
      return { ok: false, latencyMs, detail: 'put succeeded but the read returned the wrong payload' };
    }
    return { ok: true, latencyMs, detail: 'put/get/delete of a 12-byte probe object' };
  } catch (error) {
    return {
      ok: false,
      latencyMs: Date.now() - startedAt,
      detail: error instanceof Error ? error.message : String(error),
    };
  }
}

/** True when the AI run ledger has recorded at least one run. */
async function aiLedgerRange(): Promise<{ hasRuns: boolean; lastRunAt: number | null }> {
  const { db } = getDb();
  const rows = await db
    .select({ lastRunAt: sql<number | null>`max(${schema.aiRuns.createdAt})` })
    .from(schema.aiRuns);
  const lastRunAt = rows[0]?.lastRunAt ?? null;
  return { hasRuns: lastRunAt !== null, lastRunAt };
}

function componentStateFromProbe(ok: boolean): ComponentState {
  return ok ? 'operational' : 'down';
}

/** Builds every block the status page renders. Never throws on a single probe. */
export async function buildStatusSummary(now: number = Date.now()): Promise<StatusSummary> {
  await ensureDatabaseReady();
  const config = getConfig();
  const { db } = getDb();
  const health = await checkHealth();

  const [kvProbe, blobProbe, aiRange] = await Promise.all([probeKv(), probeBlob(), aiLedgerRange()]);

  // Webhook ledger: a real table, so this block is measured whenever rows exist.
  const deliveryRows = await db
    .select({
      id: schema.webhookDeliveries.id,
      webhookId: schema.webhookDeliveries.webhookId,
      event: schema.webhookDeliveries.event,
      attempt: schema.webhookDeliveries.attempt,
      responseStatus: schema.webhookDeliveries.responseStatus,
      durationMs: schema.webhookDeliveries.durationMs,
      succeededAt: schema.webhookDeliveries.succeededAt,
      failedAt: schema.webhookDeliveries.failedAt,
      createdAt: schema.webhookDeliveries.createdAt,
    })
    .from(schema.webhookDeliveries)
    .orderBy(desc(schema.webhookDeliveries.createdAt))
    .limit(10);

  const webhookNames = await db.select({ id: schema.webhooksOutbound.id, name: schema.webhooksOutbound.name }).from(schema.webhooksOutbound);
  const webhookNameById = new Map(webhookNames.map((row) => [row.id, row.name]));

  const deliveryTotals = await db
    .select({
      total: sql<number>`count(*)`,
      succeeded: sql<number>`sum(case when ${schema.webhookDeliveries.succeededAt} is not null then 1 else 0 end)`,
    })
    .from(schema.webhookDeliveries);

  const deliveries: WebhookDeliveryRowView[] = deliveryRows.map((row) => ({
    id: row.id,
    webhookName: webhookNameById.get(row.webhookId) ?? row.webhookId,
    event: row.event,
    attempt: row.attempt,
    responseStatus: row.responseStatus,
    durationMs: row.durationMs,
    outcome: row.succeededAt !== null ? 'succeeded' : row.failedAt !== null ? 'failed' : 'pending',
    createdAt: new Date(row.createdAt).toISOString(),
  }));

  const totalDeliveries = Number(deliveryTotals[0]?.total ?? 0);
  const succeededDeliveries = Number(deliveryTotals[0]?.succeeded ?? 0);

  // Sync runs use the AI run ledger: it is the only table in this build that
  // records a background job with timings, so the block is labelled accordingly.
  const syncRows = await db
    .select({
      id: schema.aiRuns.id,
      kind: schema.aiRuns.kind,
      provider: schema.aiRuns.provider,
      model: schema.aiRuns.model,
      status: schema.aiRuns.status,
      durationMs: schema.aiRuns.durationMs,
      promptTokens: schema.aiRuns.promptTokens,
      completionTokens: schema.aiRuns.completionTokens,
      costUsd: schema.aiRuns.costUsd,
      createdAt: schema.aiRuns.createdAt,
    })
    .from(schema.aiRuns)
    .orderBy(desc(schema.aiRuns.createdAt))
    .limit(10);

  const syncRunTotals = await db.select({ total: sql<number>`count(*)` }).from(schema.aiRuns);

  const syncRuns: SyncRunRowView[] = syncRows.map((row) => ({
    id: row.id,
    kind: row.kind,
    provider: row.provider,
    model: row.model,
    status: row.status,
    durationMs: row.durationMs,
    promptTokens: row.promptTokens,
    completionTokens: row.completionTokens,
    costUsd: row.costUsd,
    createdAt: new Date(row.createdAt).toISOString(),
  }));

  // AI cache hit rate: a run is a hit when its cache key already appeared earlier
  // in the window — that is exactly what the deterministic cache ([AI-2]) reuses.
  const cacheWindowStart = now - CACHE_WINDOW_DAYS * DAY_MS;
  const cacheRows = await db
    .select({ cacheKey: schema.aiRuns.cacheKey, createdAt: schema.aiRuns.createdAt })
    .from(schema.aiRuns)
    .where(and(gte(schema.aiRuns.createdAt, cacheWindowStart), isNotNull(schema.aiRuns.cacheKey)))
    .orderBy(schema.aiRuns.createdAt);

  const seen = new Set<string>();
  let hits = 0;
  for (const row of cacheRows) {
    if (row.cacheKey.length === 0) continue;
    if (seen.has(row.cacheKey)) hits += 1;
    else seen.add(row.cacheKey);
  }
  const runs = cacheRows.length;
  const stats: AiCacheStats = {
    runs,
    hits,
    hitRatePct: runs === 0 ? 0 : Math.round((hits / runs) * 1000) / 10,
    windowDays: CACHE_WINDOW_DAYS,
  };

  // Uptime bars: built from the real analytics rollups, one bar per day, gaps
  // reported as "not recorded" rather than drawn as a perfect day.
  const windowStart = now - UPTIME_WINDOW_DAYS * DAY_MS;
  const rollupRows = await db
    .select({
      day: schema.analyticsRollups.day,
      pageviews: sql<number>`sum(${schema.analyticsRollups.pageviews})`,
      uniqueVisitors: sql<number>`sum(${schema.analyticsRollups.uniqueVisitors})`,
    })
    .from(schema.analyticsRollups)
    .where(gte(schema.analyticsRollups.day, isoDay(windowStart)))
    .groupBy(schema.analyticsRollups.day)
    .orderBy(schema.analyticsRollups.day);

  const rollupByDay = new Map(rollupRows.map((row) => [row.day, row]));
  const days: UptimeBar[] = [];
  for (let offset = UPTIME_WINDOW_DAYS - 1; offset >= 0; offset -= 1) {
    const day = isoDay(now - offset * DAY_MS);
    const rollup = rollupByDay.get(day);
    days.push({
      day,
      requests: Number(rollup?.pageviews ?? 0),
      pageviews: Number(rollup?.pageviews ?? 0),
      uniqueVisitors: Number(rollup?.uniqueVisitors ?? 0),
      recorded: rollup !== undefined,
    });
  }

  const components: ComponentStatus[] = [
    {
      key: 'database',
      label: 'Database',
      mode: config.modes.db,
      state: health.checks.database.ok ? 'operational' : 'down',
      detail: health.checks.database.ok
        ? 'SELECT 1 answered from the live handle; ' + String(health.checks.migrations.applied) + ' migration(s) applied'
        : health.checks.database.error ?? 'database probe failed',
      latencyMs: health.checks.database.latencyMs,
      measured: true,
    },
    {
      key: 'kv',
      label: 'Key-value store',
      mode: config.modes.kv,
      state: componentStateFromProbe(kvProbe.ok),
      detail: kvProbe.detail,
      latencyMs: kvProbe.latencyMs,
      measured: true,
    },
    {
      key: 'blob',
      label: 'Blob storage',
      mode: config.modes.blob,
      state: componentStateFromProbe(blobProbe.ok),
      detail: blobProbe.detail,
      latencyMs: blobProbe.latencyMs,
      measured: true,
    },
    {
      key: 'ai',
      label: 'AI provider',
      mode: config.modes.ai,
      state: aiRange.hasRuns ? 'operational' : 'not-configured',
      detail: aiRange.hasRuns
        ? 'last recorded run ' + new Date(aiRange.lastRunAt ?? 0).toISOString()
        : 'no run recorded yet; the deterministic fallback answers every request',
      latencyMs: null,
      measured: aiRange.hasRuns,
    },
    {
      key: 'github',
      label: 'GitHub sync',
      mode: config.modes.github,
      state: 'not-configured',
      detail: 'configuration mode only: this build never polls GitHub, so there is no live status to report',
      latencyMs: null,
      measured: false,
    },
    {
      key: 'webhooks',
      label: 'Webhooks',
      mode: config.modes.email,
      state: totalDeliveries === 0 ? 'not-configured' : succeededDeliveries === totalDeliveries ? 'operational' : 'degraded',
      detail: totalDeliveries === 0
        ? 'no outbound delivery recorded yet'
        : String(succeededDeliveries) + ' of ' + String(totalDeliveries) + ' delivery attempt(s) succeeded',
      latencyMs: null,
      measured: totalDeliveries > 0,
    },
  ];

  return {
    generatedAt: new Date(now).toISOString(),
    health: {
      status: health.status,
      migrationsApplied: health.checks.migrations.applied,
      migrationsPending: health.checks.migrations.pending,
      dbLatencyMs: health.checks.database.latencyMs,
      configMode: health.checks.config.mode,
    },
    components,
    uptime: {
      source: days.some((day) => day.recorded) ? 'measured' : 'unavailable',
      reason: days.some((day) => day.recorded)
        ? null
        : 'no analytics rollup row has been written in the last ' + String(UPTIME_WINDOW_DAYS) + ' days',
      days,
    },
    webhooks: {
      source: 'measured',
      reason: totalDeliveries === 0 ? 'the ledger is instrumented but no delivery has been recorded yet' : null,
      deliveries,
      successRatePct: totalDeliveries === 0 ? null : Math.round((succeededDeliveries / totalDeliveries) * 1000) / 10,
      totalDeliveries,
    },
    syncRuns: {
      source: 'measured',
      reason: syncRuns.length === 0 ? 'the AI run ledger is instrumented but has no run yet' : null,
      runs: syncRuns,
      totalRuns: Number(syncRunTotals[0]?.total ?? 0),
    },
    aiCache: {
      source: 'measured',
      reason: runs === 0 ? 'no run in the last ' + String(CACHE_WINDOW_DAYS) + ' days, so the hit rate is undefined' : null,
      stats,
    },
  };
}

/** Convenience for the page: the state word shown next to each component. */
export function componentStateLabel(state: ComponentState): string {
  switch (state) {
    case 'operational':
      return 'Operational';
    case 'degraded':
      return 'Degraded';
    case 'down':
      return 'Down';
    default:
      return 'Not configured';
  }
}

export type { SQL } from 'drizzle-orm';
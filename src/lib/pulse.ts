import 'server-only';
import { and, eq, isNotNull, isNull, ne, sql } from 'drizzle-orm';
import type { DbClient } from '@/lib/db';
import { analyticsRollups, projects, projectReleases, waitlistEntries } from '@/lib/db/schema';

/**
 * Anonymised platform counters ([PRIV-2], [PULSE]).
 *
 * `/api/pulse` answers with aggregates only: no paths, no referrers, no
 * countries, no addresses and no row ids. A single visitor can never be
 * identified from the payload, which is the point of the cookieless counters.
 */

export interface PulseCounters {
  readonly pageviews7d: number;
  readonly visitors7d: number;
  readonly ctaClicks7d: number;
  readonly days: number;
  readonly projectsPublished: number;
  readonly releasesPublished: number;
  readonly waitlistConfirmed: number;
}

/** UTC day key, matching the rollup writer. */
export function dayKey(timestamp: number): string {
  return new Date(timestamp).toISOString().slice(0, 10);
}

function asCount(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : 0;
}

/** Aggregates the last `days` rollup days plus published totals. */
export async function pulseCounters(db: DbClient, now: number, days = 7): Promise<PulseCounters> {
  const since = dayKey(now - (days - 1) * 24 * 60 * 60 * 1000);
  const rollups = await db
    .select({
      pageviews: sql<number>`coalesce(sum(pageviews), 0)`,
      visitors: sql<number>`coalesce(sum(unique_visitors), 0)`,
      clicks: sql<number>`coalesce(sum(cta_clicks), 0)`,
    })
    .from(analyticsRollups)
    .where(sql`day >= ${since}`);
  const totals = rollups[0] ?? { pageviews: 0, visitors: 0, clicks: 0 };
  const publishedProjects = await db
    .select({ id: projects.id })
    .from(projects)
    .where(and(
      eq(projects.visibility, 'public'),
      isNotNull(projects.publishedAt),
      isNull(projects.deletedAt),
      ne(projects.contentOrigin, 'demo'),
    ));
  const publishedReleases = await db
    .select({ id: projectReleases.id })
    .from(projectReleases)
    .innerJoin(projects, eq(projects.id, projectReleases.projectId))
    .where(and(
      eq(projectReleases.isPublished, true),
      eq(projects.visibility, 'public'),
      isNotNull(projects.publishedAt),
      isNull(projects.deletedAt),
      ne(projects.contentOrigin, 'demo'),
    ));
  const confirmed = await db.select({ id: waitlistEntries.id }).from(waitlistEntries).where(sql`status = 'confirmed'`);
  return {
    pageviews7d: asCount(totals.pageviews),
    visitors7d: asCount(totals.visitors),
    ctaClicks7d: asCount(totals.clicks),
    days,
    projectsPublished: publishedProjects.length,
    releasesPublished: publishedReleases.length,
    waitlistConfirmed: confirmed.length,
  };
}

/** Records one pageview into the daily rollup (cookieless, no identifiers). */
export async function recordPageview(
  db: DbClient,
  input: { path: string; day: string; projectId?: string | null; now: number },
): Promise<void> {
  const id = 'ar_' + input.day + '_' + String(Math.abs(hashString(input.path)) >>> 0);
  const existing = await db
    .select({ id: analyticsRollups.id })
    .from(analyticsRollups)
    .where(sql`day = ${input.day} and path = ${input.path}`)
    .limit(1);
  if (existing[0]) {
    await db
      .update(analyticsRollups)
      .set({ pageviews: sql`pageviews + 1`, updatedAt: input.now })
      .where(sql`id = ${existing[0].id}`);
    return;
  }
  await db
    .insert(analyticsRollups)
    .values({
      id,
      day: input.day,
      path: input.path.slice(0, 200),
      projectId: input.projectId ?? null,
      pageviews: 1,
      uniqueVisitors: 0,
      ctaClicks: 0,
      referrersJson: '{}',
      countriesJson: '{}',
      createdAt: input.now,
      updatedAt: input.now,
    })
    .onConflictDoNothing();
}

function hashString(value: string): number {
  let hash = 0;
  for (let position = 0; position < value.length; position += 1) {
    hash = (hash * 31 + value.charCodeAt(position)) | 0;
  }
  return hash;
}

/**
 * Site settings service ([PRJ-15], [CFG-7]).
 *
 * Brand strings, the primary domain and the accent colour live in
 * `site_settings` and nowhere else, so this module is the only writer. Feature
 * flags are tiered: Tier B flags are forced off unless the owner opts in, which
 * keeps a zero-env first launch free of half-built surfaces.
 */
import { eq } from 'drizzle-orm';
import { siteSettings } from '@/lib/db/schema';
import { withTransaction, type DbExecutor } from '@/lib/db';
import { recordAudit } from '@/lib/services/audit';
import { notFound, validationError } from '@/lib/services/errors';
import { nowMs, withDb, type ServiceContext } from '@/lib/services/context';
import { settingsUpdateSchema } from '@/lib/services/schemas';
import { TAGS } from '@/lib/services/tags';

export type SiteSettingsRow = typeof siteSettings.$inferSelect;

/** Feature flags that default to OFF (Tier B: shipped but opt-in). */
export const TIER_B_FLAGS = [
  'waitlistEnabled',
  'analyticsEnabled',
  'agentsEnabled',
  'webhooksEnabled',
  'publicApiEnabled',
  'magicLinkLoginEnabled',
  'aiAssistEnabled',
] as const;

export type TierBFlag = (typeof TIER_B_FLAGS)[number];

/** Tier A flags default to ON (core read-only surfaces). */
export const TIER_A_FLAGS = ['publicSiteEnabled', 'docsEnabled', 'roadmapEnabled', 'releasesEnabled'] as const;

export type FeatureFlagTier = 'A' | 'B';

/** Returns the tier for a flag name; unknown flags are Tier B (safe default). */
export function flagTier(flag: string): FeatureFlagTier {
  return (TIER_A_FLAGS as readonly string[]).includes(flag) ? 'A' : 'B';
}

/**
 * Resolves the effective flag map: Tier A defaults on, Tier B defaults off, and
 * explicit values win. Unknown keys are preserved but never enabled by default.
 */
export function resolveFeatureFlags(raw: Readonly<Record<string, unknown>>): Record<string, boolean> {
  const resolved: Record<string, boolean> = {};
  for (const flag of TIER_A_FLAGS) resolved[flag] = true;
  for (const flag of TIER_B_FLAGS) resolved[flag] = false;
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === 'boolean') resolved[key] = value;
  }
  return resolved;
}

/** The single settings row, or null before seeding ([PRJ-15]). */
export async function getSiteSettings(executor: DbExecutor): Promise<SiteSettingsRow | null> {
  const rows = await executor.select().from(siteSettings).limit(1);
  return rows[0] ?? null;
}

/** Reads settings and throws a typed error when the row is missing. */
export async function requireSiteSettings(executor: DbExecutor): Promise<SiteSettingsRow> {
  const row = await getSiteSettings(executor);
  if (!row) throw notFound('site_settings', 'singleton');
  return row;
}

/** Effective feature flags for the current settings row ([PRJ-15]). */
export async function getFeatureFlags(executor: DbExecutor): Promise<Record<string, boolean>> {
  const row = await requireSiteSettings(executor);
  let raw: Record<string, unknown> = {};
  try {
    raw = JSON.parse(row.featureFlagsJson) as Record<string, unknown>;
  } catch {
    raw = {};
  }
  return resolveFeatureFlags(raw);
}

function parseInput<T>(schema: { safeParse: (value: unknown) => { success: boolean; data?: T; error?: { issues: { path: (string | number)[]; message: string }[] } } }, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    const issues = result.error?.issues ?? [];
    throw validationError(issues.map((issue) => issue.path.join('.') + ': ' + issue.message).join('; ') || 'invalid input', { issues });
  }
  return result.data as T;
}

/** Updates the settings row with validation and an audit diff ([PRJ-15]). */
export async function updateSiteSettings(context: ServiceContext, input: unknown): Promise<SiteSettingsRow> {
  const data = parseInput(settingsUpdateSchema, input);
  return withTransaction(context.db, async (tx) => {
    const executor = tx as unknown as DbExecutor;
    const txContext = withDb(context, executor);
    const before = await requireSiteSettings(executor);
    if (data.accentHex) {
      const hex = data.accentHex.replace('#', '');
      const normalized = hex.length === 3 ? hex.split('').map((ch) => ch + ch).join('') : hex;
      if (!/^([0-9a-fA-F]{6})$/.test(normalized)) throw validationError('accent colour must be a hex triplet', { accentHex: data.accentHex });
    }
    await tx
      .update(siteSettings)
      .set({ ...data, updatedAt: nowMs(txContext) })
      .where(eq(siteSettings.id, before.id));
    const after = await requireSiteSettings(executor);
    await recordAudit(executor, txContext, {
      action: 'settings.update',
      entityType: 'site_settings',
      entityId: before.id,
      before: { studioName: before.studioName, primaryDomain: before.primaryDomain, accentHex: before.accentHex },
      after: { studioName: after.studioName, primaryDomain: after.primaryDomain, accentHex: after.accentHex },
      metadata: { fields: Object.keys(data) },
    });
    if (context.invalidate) await context.invalidate([TAGS.sitesettings]);
    return after;
  });
}

/** Enables or disables one feature flag, enforcing the Tier B default ([PRJ-15]). */
export async function setFeatureFlag(context: ServiceContext, flag: string, enabled: boolean): Promise<Record<string, boolean>> {
  return withTransaction(context.db, async (tx) => {
    const executor = tx as unknown as DbExecutor;
    const txContext = withDb(context, executor);
    const before = await requireSiteSettings(executor);
    let raw: Record<string, boolean> = {};
    try {
      const parsedValue = JSON.parse(before.featureFlagsJson) as unknown;
      if (parsedValue && typeof parsedValue === 'object' && !Array.isArray(parsedValue)) {
        for (const [key, value] of Object.entries(parsedValue as Record<string, unknown>)) {
          if (typeof value === 'boolean') raw[key] = value;
        }
      }
    } catch {
      raw = {};
    }
    raw[flag] = enabled;
    const next = resolveFeatureFlags(raw);
    await tx
      .update(siteSettings)
      .set({ featureFlagsJson: JSON.stringify(next), updatedAt: nowMs(txContext) })
      .where(eq(siteSettings.id, before.id));
    await recordAudit(executor, txContext, {
      action: 'settings.update',
      entityType: 'site_settings',
      entityId: before.id,
      before: { [flag]: resolveFeatureFlags(raw)[flag] ?? null },
      after: { [flag]: enabled },
      metadata: { flag, tier: flagTier(flag) },
    });
    if (context.invalidate) await context.invalidate([TAGS.sitesettings]);
    return next;
  });
}

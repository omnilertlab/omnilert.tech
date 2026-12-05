/**
 * P2 integration proof [DB-1..DB-5]: the real migration SQL is applied to a
 * throwaway SQLite file inside the OS temp directory (never the repository
 * `.data/` folder), then the seed is exercised for idempotency, cascade deletes
 * and corrupt-JSON tolerance.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { applyPragmas, createDb, CONNECTION_PRAGMAS, resolveDatabaseUrl, withTransaction } from '@/lib/db/index';
import type { DbHandle } from '@/lib/db/index';
import { ensureDatabaseReady, listMigrationFiles, needsSeed, runMigrations } from '@/lib/db/migrate';
import {
  divisions,
  mediaAssets,
  projectDocs,
  projectRelationships,
  projectReleases,
  projectRoadmapItems,
  projects,
  siteSettings,
  TABLES,
  TABLE_NAMES,
  waitlistEntries,
} from '@/lib/db/schema';
import { seededDocCount, SEED_DOCS, SEED_GUIDES, SEED_RELEASES, SEED_RELATIONSHIPS, SEED_ROADMAP_ITEMS } from '@/lib/seed/index';
import { seedStudioDatabase, SEED_COUNTS, SEED_IDS } from '@/lib/seed/index';
import {
  findUnregisteredJsonColumns,
  parseJsonColumnResult,
  parseRowJsonColumns,
  readFeatureFlags,
  readLanguages,
  readTags,
  readWeeklyCommits,
  serializeJsonColumn,
} from '@/lib/db/json';
import { PRIVATE_SEED_SLUGS, UNLISTED_SEED_SLUGS } from '@/lib/seed/sample-projects';

const MIGRATION_FILES = listMigrationFiles();

let tmpDir: string;
let handle: DbHandle | null = null;

function tempDatabasePath(): string {
  return path.join(tmpDir, 'foundry.db');
}

async function freshHandle(): Promise<DbHandle> {
  const url = 'file:' + tempDatabasePath().replace(/\\/g, '/');
  const created = createDb(url);
  handle = created;
  await applyPragmas(created.client);
  await runMigrations(created.client);
  return created;
}

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'foundry-db-'));
});

/**
 * Best-effort cleanup: on Windows LibSQL can hold the WAL handle for a moment
 * after close(), so a failed unlink must never fail an assertion.
 */
function cleanupTempDir(dir: string): void {
  try {
    fs.rmSync(dir, { recursive: true, force: true });
  } catch {
    // The OS reclaims the temp directory; nothing to fix here.
  }
}

afterEach(() => {
  try {
    handle?.close();
  } catch {
    // A failed close must never mask the assertion that already ran.
  } finally {
    handle = null;
    cleanupTempDir(tmpDir);
  }
});

describe('DB-1: schema and migrations', () => {
  it('declares the 21 tables the brief enumerates', () => {
    expect(TABLE_NAMES).toHaveLength(21);
    expect(new Set(TABLE_NAMES).size).toBe(21);
    expect(TABLE_NAMES).toContain('projects');
    expect(TABLE_NAMES).toContain('analytics_rollups');
  });

  it('ships one ordered migration file covering every table', () => {
    expect(MIGRATION_FILES.length).toBeGreaterThanOrEqual(1);
    expect(MIGRATION_FILES[0]).toMatch(/^\d{4}_init\.sql$/);
    const first = MIGRATION_FILES[0] as string;
    const sql = fs.readFileSync(path.join(process.cwd(), 'drizzle', first), 'utf8');
    for (const name of TABLE_NAMES) expect(sql).toContain('CREATE TABLE IF NOT EXISTS "' + name + '"');
  });

  it('applies migrations once and records them in __migrations', async () => {
    const db = await freshHandle();
    const applied = await db.client.execute({ sql: 'select name from sqlite_master where type = ? order by name', args: ['table'] });
    const names = applied.rows.map((row) => String(row.name));
    for (const table of TABLE_NAMES) expect(names).toContain(table);
    const recorded = await db.client.execute('select count(*) as n from __migrations');
    expect(Number(recorded.rows[0]?.n)).toBe(MIGRATION_FILES.length);
    const second = await runMigrations(db.client);
    expect(second.applied).toHaveLength(0);
    expect(second.skipped.length).toBe(MIGRATION_FILES.length);
  });

  it('enables foreign keys and WAL via the documented pragmas', async () => {
    const db = await freshHandle();
    expect(CONNECTION_PRAGMAS.length).toBe(3);
    const fk = await db.client.execute('PRAGMA foreign_keys');
    expect(Number(fk.rows[0]?.foreign_keys)).toBe(1);
    const journal = await db.client.execute('PRAGMA journal_mode');
    expect(String(journal.rows[0]?.journal_mode).toLowerCase()).toBe('wal');
  });

  it('resolves a zero-env local file URL under DATA_DIR', () => {
    const resolved = resolveDatabaseUrl({});
    expect(resolved.url.startsWith('file:')).toBe(true);
    expect(resolved.url).toContain('foundry.db');
  });
});

describe('DB-2: idempotent seed', () => {
  it('seeds the documented portfolio then reports a no-op re-run', async () => {
    const db = await freshHandle();
    expect(await needsSeed(db)).toBe(true);
    const first = await seedStudioDatabase(db.db);
    expect(first.seeded).toBe(true);
    expect(first.siteSettings).toBe(1);
    expect(first.divisions).toBe(6);
    expect(first.projects).toBe(8);
    // Project docs plus the twelve studio guides ([PUB-11]).
    expect(first.docs).toBe(seededDocCount() + SEED_GUIDES.length);
    expect(first.docs).toBe(12);
    expect(first.releases).toBe(0);
    expect(first.roadmapItems).toBe(0);
    expect(first.relationships).toBe(0);
    const second = await seedStudioDatabase(db.db);
    expect(second.seeded).toBe(false);
    expect(await needsSeed(db)).toBe(false);
    expect(await db.db.select().from(projects)).toHaveLength(8);
    expect(await db.db.select().from(projectDocs)).toHaveLength(12);
  });

  it('bootstraps migrations and seed on first read, then stays a no-op', async () => {
    const db = createDb('file:' + tempDatabasePath().replace(/\\/g, '/'));
    handle = db;
    const first = await ensureDatabaseReady({ handle: db });
    expect(first.migrations.applied.length).toBeGreaterThanOrEqual(1);
    expect(first.seeded?.seeded).toBe(true);
    expect(first.seeded?.projects).toBe(8);
    const second = await ensureDatabaseReady({ handle: db });
    expect(second.migrations.applied).toHaveLength(0);
    expect(second.seeded).toBeNull();
    const forced = await ensureDatabaseReady({ handle: db, forceSeed: true });
    expect(forced.seeded?.seeded).toBe(false);
  });

  it('stores exactly one site settings row with the seeded domain', async () => {
    const db = await freshHandle();
    await seedStudioDatabase(db.db);
    await seedStudioDatabase(db.db);
    const rows = await db.db.select().from(siteSettings);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.id).toBe(SEED_IDS.siteSettings);
    expect(rows[0]?.primaryDomain.length).toBeGreaterThan(0);
  });

  // AD-80: the seed declares no private or unlisted projects — every seeded
  // project is public, and private drafts are created by admins, not seeded.
  it('keeps private and unlisted seeds out of the public set', async () => {
    const db = await freshHandle();
    await seedStudioDatabase(db.db);
    const rows = await db.db.select().from(projects);
    const publicSlugs = rows.filter((row) => row.visibility === 'public').map((row) => row.slug);
    expect(publicSlugs).toHaveLength(8);
    for (const slug of PRIVATE_SEED_SLUGS) expect(publicSlugs).not.toContain(slug);
    for (const slug of UNLISTED_SEED_SLUGS) expect(publicSlugs).not.toContain(slug);
    expect(PRIVATE_SEED_SLUGS).toHaveLength(0);
    expect(UNLISTED_SEED_SLUGS).toHaveLength(0);
    expect(rows.filter((row) => row.visibility === 'private')).toHaveLength(0);
    expect(rows.filter((row) => row.visibility === 'unlisted')).toHaveLength(0);
  });

  it('spreads seed content across the projects so pages can render', async () => {
    const db = await freshHandle();
    await seedStudioDatabase(db.db);
    const docs = await db.db.select().from(projectDocs);
    const releases = await db.db.select().from(projectReleases);
    // Studio guides are documentation rows with no project ([PUB-11]); project docs
    // still have to reach every project that ships documentation.
    const projectDocsRows = docs.filter((row) => row.projectId !== null);
    expect(projectDocsRows.length).toBe(docs.length - SEED_GUIDES.length);
    // AD-80: no project docs or releases are seeded — the demo content was
    // deleted with the demo projects, so both spreads are empty by design.
    expect(new Set(projectDocsRows.map((row) => row.projectId)).size).toBe(0);
    expect(new Set(releases.map((row) => row.projectId)).size).toBe(0);
    for (const row of projectDocsRows) {
      expect(row.isPublished).toBe(true);
      expect(row.tokenEstimate).toBeGreaterThan(0);
      expect(row.bodyMarkdown.startsWith('# ')).toBe(true);
    }
  });
});

describe('DB-3/DB-4: rows and JSON payloads survive a round trip', () => {
  it('round-trips every *_json column through JSON.parse', async () => {
    const db = await freshHandle();
    await seedStudioDatabase(db.db);
    const rows = await db.db.select().from(projects);
    const jsonKeys = Object.keys(rows[0] ?? {}).filter((key) => key.endsWith('Json'));
    expect(jsonKeys.length).toBeGreaterThanOrEqual(8);
    for (const row of rows) {
      for (const key of jsonKeys) {
        const value = (row as Record<string, unknown>)[key];
        expect(typeof value).toBe('string');
        expect(() => JSON.parse(String(value))).not.toThrow();
      }
    }
  });

  it('tolerates corrupt JSON without throwing', async () => {
    const db = await freshHandle();
    await seedStudioDatabase(db.db);
    const target = SEED_IDS.project('mcp-trust-ledger');
    await db.db.update(projects).set({ stackJson: '{not json' }).where(eq(projects.id, target));
    const rows = await db.db.select().from(projects).where(eq(projects.id, target));
    expect(rows[0]?.stackJson).toBe('{not json');
    expect(() => JSON.parse(String(rows[0]?.stackJson))).toThrow();
  });

  it('scripts the relationships consistently', async () => {
    const db = await freshHandle();
    await seedStudioDatabase(db.db);
    const edges = await db.db.select().from(projectRelationships);
    expect(edges).toHaveLength(SEED_RELATIONSHIPS.length);
    for (const edge of edges) {
      expect(edge.sourceProjectId).not.toBe(edge.targetProjectId);
      expect(edge.isPublic).toBe(true);
    }
  });

  it('exposes every seed collection through the module surface', () => {
    expect(SEED_GUIDES).toHaveLength(12);
    expect(SEED_ROADMAP_ITEMS).toHaveLength(0);
    expect(SEED_RELEASES).toHaveLength(0);
    expect(SEED_DOCS.length).toBe(0);
    expect(SEED_COUNTS).toMatchObject({ divisions: 6, projects: 8, guides: 12 });
  });
});

describe('DB-5: cascade deletes and transactions', () => {
  it('deletes child rows when a project is removed', async () => {
    const db = await freshHandle();
    await seedStudioDatabase(db.db);
    const projectId = SEED_IDS.project('mcp-trust-ledger');
    const otherId = SEED_IDS.project('edge-apis');
    // AD-80: no child rows are seeded any more, so the cascade is exercised
    // with rows created in-test for a real seeded project.
    await db.db.insert(projectDocs).values({ id: 'doc_cascade', projectId, slug: 'cascade-doc', title: 'Cascade doc', bodyMarkdown: '# Cascade doc', createdAt: 1, updatedAt: 1 });
    await db.db.insert(projectReleases).values({ id: 'rel_cascade', projectId, version: '0.0.1', title: 'Cascade release', releasedAt: 1, createdAt: 1, updatedAt: 1 });
    await db.db.insert(projectRoadmapItems).values({ id: 'rm_cascade', projectId, title: 'Cascade roadmap item', createdAt: 1, updatedAt: 1 });
    await db.db.insert(projectRelationships).values({ id: 'edge_cascade', sourceProjectId: projectId, targetProjectId: otherId, createdAt: 1 });
    expect((await db.db.select().from(projectDocs).where(eq(projectDocs.projectId, projectId))).length).toBeGreaterThan(0);
    await db.db.delete(projects).where(eq(projects.id, projectId));
    expect(await db.db.select().from(projectDocs).where(eq(projectDocs.projectId, projectId))).toHaveLength(0);
    expect(await db.db.select().from(projectReleases).where(eq(projectReleases.projectId, projectId))).toHaveLength(0);
    expect(await db.db.select().from(projectRoadmapItems).where(eq(projectRoadmapItems.projectId, projectId))).toHaveLength(0);
    for (const edge of await db.db.select().from(projectRelationships)) {
      expect(edge.sourceProjectId).not.toBe(projectId);
      expect(edge.targetProjectId).not.toBe(projectId);
    }
  });

  it('nulls the division reference instead of deleting the project', async () => {
    const db = await freshHandle();
    await seedStudioDatabase(db.db);
    const divisionId = SEED_IDS.division('apis');
    expect((await db.db.select().from(projects).where(eq(projects.divisionId, divisionId))).length).toBeGreaterThan(0);
    await db.db.delete(divisions).where(eq(divisions.id, divisionId));
    expect(await db.db.select().from(projects).where(eq(projects.divisionId, divisionId))).toHaveLength(0);
    expect(await db.db.select().from(projects)).toHaveLength(8);
  });

  it('rolls a transaction back when the callback throws', async () => {
    const db = await freshHandle();
    await seedStudioDatabase(db.db);
    const before = await db.db.select().from(waitlistEntries);
    await expect(
      withTransaction(db.db, async (tx) => {
        await tx.insert(waitlistEntries).values({ id: 'wl_test', emailBlindIndex: 'blind', emailCiphertext: 'cipher', source: 'test', status: 'pending', createdAt: 1 });
        throw new Error('forced rollback');
      }),
    ).rejects.toThrow('forced rollback');
    expect(await db.db.select().from(waitlistEntries)).toHaveLength(before.length);
  });

  it('keeps media assets when their project is deleted', async () => {
    const db = await freshHandle();
    await seedStudioDatabase(db.db);
    const projectId = SEED_IDS.project('mcp-trust-ledger');
    await db.db.insert(mediaAssets).values({ id: 'ma_test', projectId, key: 'k/x.png', filename: 'x.png', contentType: 'image/png', byteSize: 12, checksumSha256: 'abc', createdAt: 1 });
    await db.db.delete(projects).where(eq(projects.id, projectId));
    const assets = await db.db.select().from(mediaAssets).where(eq(mediaAssets.id, 'ma_test'));
    expect(assets).toHaveLength(1);
    expect(assets[0]?.projectId).toBeNull();
  });
});

describe('DB-3: strict JSON column validation', () => {
  it('registers every *_json column declared in the schema', () => {
    expect(findUnregisteredJsonColumns(TABLES)).toEqual([]);
  });

  it('parses a valid payload into typed data', () => {
    expect(readTags(JSON.stringify(['mcp', 'agents']))).toEqual(['mcp', 'agents']);
    expect(readLanguages(JSON.stringify({ TypeScript: 120 }))).toEqual({ TypeScript: 120 });
    expect(readWeeklyCommits(JSON.stringify([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]))).toHaveLength(12);
    expect(readFeatureFlags(JSON.stringify({ beta: true }))).toEqual({ beta: true });
  });

  it('never throws on corrupt, missing or wrong-shaped values', () => {
    for (const corrupt of ['{not json', '', 'null', '42', '[]', null, undefined]) {
      expect(readTags(corrupt)).toEqual([]);
      expect(readLanguages(corrupt)).toEqual({});
      expect(readFeatureFlags(corrupt)).toEqual({});
    }
    expect(readWeeklyCommits('[1,2,3]')).toHaveLength(12);
    expect(parseJsonColumnResult('tags_json', '{broken').ok).toBe(false);
    expect(parseJsonColumnResult('tags_json', JSON.stringify(['ok'])).ok).toBe(true);
  });

  it('validates before writing and rejects invalid payloads', () => {
    expect(serializeJsonColumn('tags_json', ['a', 'b'])).toBe(JSON.stringify(['a', 'b']));
    expect(() => serializeJsonColumn('tags_json', { nope: true })).toThrow(TypeError);
    expect(() => serializeJsonColumn('weekly_commits_12w_json', [1, 2, 3])).toThrow(/weekly_commits_12w_json/);
    expect(() => serializeJsonColumn('feature_flags_json', { beta: 'yes' })).toThrow(TypeError);
  });

  it('parses whole rows without mutating non-JSON fields', async () => {
    const db = await freshHandle();
    await seedStudioDatabase(db.db);
    const rows = await db.db.select().from(projects);
    const parsed = parseRowJsonColumns(rows[0] as Record<string, unknown>);
    expect(typeof parsed.slug).toBe('string');
    expect(Array.isArray(parsed.tagsJson)).toBe(true);
    expect(typeof parsed.languagesJson).toBe('object');
    expect((parsed.weeklyCommits12wJson as number[]).length).toBe(12);
  });

  it('degrades a corrupted row to defaults instead of throwing', async () => {
    const db = await freshHandle();
    await seedStudioDatabase(db.db);
    const target = SEED_IDS.project('mcp-trust-ledger');
    await db.db.update(projects).set({ customMetricsJson: '[[[', languagesJson: 'nope' }).where(eq(projects.id, target));
    const rows = await db.db.select().from(projects).where(eq(projects.id, target));
    const parsed = parseRowJsonColumns(rows[0] as Record<string, unknown>);
    expect(parsed.customMetricsJson).toEqual([]);
    expect(parsed.languagesJson).toEqual({});
    expect(parsed.slug).toBe('mcp-trust-ledger');
  });
});

describe('BRAND requirements ([BRAND-1]–[BRAND-4])', () => {
  it('[BRAND-1]/[BRAND-2] seeds the default white-label studio profile', async () => {
    const db = await freshHandle();
    await seedStudioDatabase(db.db);
    const settings = await db.db.select().from(siteSettings).limit(1);
    expect(settings).toHaveLength(1);
    const row = settings[0];
    expect(row?.studioName).toBe('OmniLertLab');
    expect(row?.primaryDomain).toBe('omnilert.tech');
    expect(row?.accentHex).toBeTruthy();
  });

  it('[BRAND-3] allows white-label updates without touching code', async () => {
    const db = await freshHandle();
    await seedStudioDatabase(db.db);
    await db.db.update(siteSettings).set({ studioName: 'Custom Studio', primaryDomain: 'custom.studio' });
    const updated = await db.db.select().from(siteSettings).limit(1);
    expect(updated[0]?.studioName).toBe('Custom Studio');
    expect(updated[0]?.primaryDomain).toBe('custom.studio');
  });

  it('[BRAND-4] configures Tier A flags as active and Tier B as opt-in', async () => {
    const { resolveFeatureFlags } = await import('@/lib/services/settings');
    const flags = resolveFeatureFlags({});
    expect(flags.publicSiteEnabled).toBe(true);
    expect(flags.roadmapEnabled).toBe(true);
    expect(flags.waitlistEnabled).toBe(false);
  });
});

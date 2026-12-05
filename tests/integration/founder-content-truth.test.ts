import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { createDb, resetDb } from '@/lib/db';
import { ensureDatabaseReady, runMigrations } from '@/lib/db/migrate';
import { auditLogs, mediaAssets, projectRelationships, projects } from '@/lib/db/schema';
import { resetConfigCache } from '@/lib/config';
import { resetBlob } from '@/lib/blob';
import { resetKv } from '@/lib/kv';
import {
  getPublicChangelog,
  getPublicProject,
  getPublicProjectLogoAsset,
  getPublicRelationshipsForProjects,
  listAddressableProjects,
  listPublicProjects,
  toPublicProject,
} from '@/lib/content/projects';
import { getStudioProfile } from '@/lib/content/studio';
import { buildSearchIndex } from '@/lib/search';
import { isServiceError } from '@/lib/services/errors';
import { updateSiteSettings } from '@/lib/services/settings';
import { seedStudioDatabase, SEED_PROJECTS } from '@/lib/seed';
import sitemap from '@/app/sitemap';
import { generateMetadata as generateProjectMetadata } from '@/app/(public)/projects/[slug]/page';
import { createHarness, type Harness } from './service-harness';

const REAL_PUBLIC_SLUG = 'omnilert-lab';
const previousDataDir = process.env.DATA_DIR;
const previousShowDemo = process.env.SHOW_DEMO_CONTENT;
let harness: Harness;

function useProcessDatabase(): void {
  process.env.DATA_DIR = harness.dir;
  process.env.SHOW_DEMO_CONTENT = 'false';
  resetConfigCache();
  resetKv();
  resetBlob();
  resetDb();
}

function dropProcessDatabase(): void {
  resetDb();
  resetKv();
  resetBlob();
  if (previousDataDir === undefined) delete process.env.DATA_DIR;
  else process.env.DATA_DIR = previousDataDir;
  if (previousShowDemo === undefined) delete process.env.SHOW_DEMO_CONTENT;
  else process.env.SHOW_DEMO_CONTENT = previousShowDemo;
  resetConfigCache();
}

/**
 * AD-80: demo projects are no longer seeded, so tests that need one create it
 * explicitly. The fixture is a public demo-origin row: hidden from public
 * reads by default, visible only with SHOW_DEMO_CONTENT=true, and never
 * indexed.
 */
async function insertDemoFixture(): Promise<void> {
  await harness.db.insert(projects).values({
    id: 'demo_fixture',
    slug: 'demo-fixture',
    name: 'Demo Fixture',
    tagline: 'Demo',
    summary: 'Demo',
    contentOrigin: 'demo',
    visibility: 'public',
    publishedAt: 1,
    createdAt: 1,
    updatedAt: 1,
  });
}

beforeEach(async () => {
  harness = await createHarness();
  await seedStudioDatabase(harness.db);
  useProcessDatabase();
});

afterEach(() => {
  dropProcessDatabase();
  harness.close();
});

describe('founder identity is real, editable and machine-readable', () => {
  it('seeds Mehrshad Hamavandy without inventing an employer or client history', async () => {
    const studio = await getStudioProfile();
    expect(studio.studioName).toBe('OmniLertLab');
    expect(studio.founderName).toBe('Mehrshad Hamavandy');
    expect(studio.founderRole).toBe('Founder & software developer');
    expect(studio.founderBio).toContain('OmniLertLab');
    expect(studio.founderBio).not.toMatch(/client|testimonial|employer|years of experience/i);
    expect(studio.founderProfileUrl).toBe('https://github.com/omnilertlab');
    // AD-84: Person sameAs carries the two verified founder profiles only —
    // LinkedIn was missing and the lab's own site is not a person profile.
    expect(studio.founderSameAs).toEqual(['https://www.linkedin.com/in/mehrshud', 'https://github.com/omnilertlab']);
  });

  it('stores flat feature flags and usable SEO defaults instead of silent empty fallbacks', async () => {
    const studio = await getStudioProfile();
    expect(studio.featureFlags.publicSiteEnabled).toBe(true);
    expect(studio.featureFlags.analyticsEnabled).toBe(false);
    expect(studio.featureFlags.showDemoContent).not.toBe(true);
    expect(studio.seoDefaults.title).toContain('Mehrshad Hamavandy');
    expect(studio.seoDefaults.description).toContain('OmniLertLab');
  });

  it('validates, persists and audits founder profile edits', async () => {
    const updated = await updateSiteSettings(harness.context, {
      founderName: 'Mehrshad Hamavandy',
      founderRole: 'Founder and software engineer',
      founderBio: 'Builds Omnilert Lab and writes about the decisions behind it.',
      founderProfileUrl: 'https://github.com/omnilertlab',
      founderSameAsJson: JSON.stringify(['https://github.com/omnilertlab']),
    });
    expect(updated.founderRole).toBe('Founder and software engineer');
    const rows = await harness.db.select().from(auditLogs).where(eq(auditLogs.action, 'settings.update'));
    const latest = rows.at(-1);
    expect(latest).toBeDefined();
    expect(JSON.parse(latest?.afterJson ?? '{}').founderName).toBe('Mehrshad Hamavandy');
  });

  it('rejects unsafe founder URLs and malformed same-as data', async () => {
    await expect(updateSiteSettings(harness.context, { founderProfileUrl: 'javascript:alert(1)' })).rejects.toSatisfy(
      (error: unknown) => isServiceError(error) && error.code === 'validation',
    );
    await expect(updateSiteSettings(harness.context, { founderSameAsJson: '{broken' })).rejects.toSatisfy(
      (error: unknown) => isServiceError(error) && error.code === 'validation',
    );
  });
});

describe('seeded content is real work, never demo fixtures', () => {
  // AD-80: the demo seed projects were deleted with their fixtures. Every
  // seeded project is real work with a manual or GitHub origin; demo rows are
  // test-only fixtures created explicitly inside a test, never seeded.
  it('seeds only real projects with manual or GitHub origins', async () => {
    const rows = await harness.db.select({ slug: projects.slug, contentOrigin: projects.contentOrigin }).from(projects);
    const bySlug = new Map(rows.map((row) => [row.slug, row.contentOrigin]));
    expect(rows).toHaveLength(SEED_PROJECTS.length);
    for (const project of SEED_PROJECTS) {
      expect(['manual', 'github']).toContain(bySlug.get(project.slug));
      expect(bySlug.get(project.slug), project.slug).not.toBe('demo');
    }
    expect(bySlug.get(REAL_PUBLIC_SLUG)).toBe('github');
  });

  it('exposes the real flagship stack from the canonical stored shape', async () => {
    const project = await getPublicProject(REAL_PUBLIC_SLUG);
    expect(project?.stack).toEqual(expect.arrayContaining(['Next.js', 'React', 'TypeScript', 'Drizzle ORM', 'LibSQL']));
  });

  it('lists every real project from every public read by default', async () => {
    const expectedSlugs = [...SEED_PROJECTS.map((project) => project.slug)].sort();
    expect([...(await listPublicProjects()).map((project) => project.slug)].sort()).toEqual(expectedSlugs);
    expect(await getPublicProject('edge-pulse')).toBeNull();
    expect([...(await listAddressableProjects()).map((project) => project.slug)].sort()).toEqual(expectedSlugs);
    expect(await getPublicChangelog()).toEqual([]);
    expect([...(await buildSearchIndex(1)).documents.map((document) => document.slug)].sort()).toEqual(expectedSlugs);
    const entries = await sitemap();
    expect(entries.some((entry) => entry.url.includes('/projects/edge-pulse'))).toBe(false);
    expect(entries.some((entry) => entry.url.includes('/projects/' + REAL_PUBLIC_SLUG))).toBe(true);
  });

  it('does not expose a demo fixture logo or relationship target', async () => {
    await insertDemoFixture();
    const demo = await harness.db.select().from(projects).where(eq(projects.slug, 'demo-fixture')).limit(1);
    const real = await harness.db.select().from(projects).where(eq(projects.slug, REAL_PUBLIC_SLUG)).limit(1);
    expect(demo[0]).toBeDefined();
    expect(real[0]).toBeDefined();
    await harness.db.insert(mediaAssets).values({
      id: 'asset_demo_logo',
      key: 'logos/demo-fixture.svg',
      filename: 'demo-fixture.svg',
      contentType: 'image/svg+xml',
      checksumSha256: '0'.repeat(64),
      altText: 'Demo Fixture',
      projectId: demo[0]!.id,
      createdAt: 1,
    });
    await harness.db.update(projects).set({ logoAssetId: 'asset_demo_logo' }).where(eq(projects.id, demo[0]!.id));
    await harness.db.insert(projectRelationships).values({
      id: 'rel_demo_target',
      sourceProjectId: real[0]!.id,
      targetProjectId: demo[0]!.id,
      kind: 'depends_on',
      label: 'Demo dependency',
      isPublic: true,
      sortOrder: 0,
      createdAt: 1,
    });
    expect(await getPublicProjectLogoAsset('demo-fixture')).toBeNull();
    const relationships = await getPublicRelationshipsForProjects([real[0]!.id]);
    expect(relationships.get(real[0]!.id)).toEqual([]);
  });

  it('includes demo rows only after explicit test-mode opt-in', async () => {
    await insertDemoFixture();
    expect((await listPublicProjects()).map((project) => project.slug)).not.toContain('demo-fixture');
    process.env.SHOW_DEMO_CONTENT = 'true';
    resetConfigCache();
    const listed = await listPublicProjects();
    expect(listed.map((project) => project.slug)).toContain('demo-fixture');
    expect(listed.map((project) => project.slug)).toContain(REAL_PUBLIC_SLUG);
    expect((await getPublicProject('demo-fixture'))?.slug).toBe('demo-fixture');
  });

  it('marks opted-in demo project metadata as non-indexable', async () => {
    await insertDemoFixture();
    process.env.SHOW_DEMO_CONTENT = 'true';
    resetConfigCache();
    const metadata = await generateProjectMetadata({ params: Promise.resolve({ slug: 'demo-fixture' }) });
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });
});

describe('stored source links survive the public contract', () => {
  it('normalizes legacy url links to href without dropping repository evidence', async () => {
    const row = await harness.db.select().from(projects).where(eq(projects.slug, REAL_PUBLIC_SLUG)).limit(1);
    expect(row[0]).toBeDefined();
    const project = toPublicProject(
      { ...row[0]!, linksJson: JSON.stringify([{ label: 'Source', url: 'https://github.com/omnilertlab/omnilertlab', kind: 'repo' }]) },
      { docsCount: 0, releasesCount: 0, latestRelease: null, logo: null },
    );
    expect(project.links).toEqual([{ label: 'Source', href: 'https://github.com/omnilertlab/omnilertlab', kind: 'repo' }]);
  });

  it('recognizes both repo and repository link kinds in structured data', () => {
    const source = fs.readFileSync(path.join(process.cwd(), 'src/app/(public)/projects/[slug]/page.tsx'), 'utf8');
    expect(source).toMatch(/link\.kind === "repo"/);
    expect(source).toMatch(/link\.kind === "repository"/);
  });
});

describe('migration 0006 repairs existing databases', () => {
  it('adds the real flagship to a populated legacy database without overwriting operator edits', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'foundry-founder-repair-'));
    const migrations = path.join(dir, 'drizzle');
    fs.mkdirSync(migrations);
    const sourceDir = path.join(process.cwd(), 'drizzle');
    for (const file of fs.readdirSync(sourceDir).filter((name) => /^000[0-5]_.*\.sql$/.test(name))) {
      fs.copyFileSync(path.join(sourceDir, file), path.join(migrations, file));
    }
    const handle = createDb('file:' + path.join(dir, 'legacy.db').split(path.sep).join('/'));
    try {
      await runMigrations(handle.client, migrations);
      await handle.client.execute(`INSERT INTO site_settings
        (id, studio_name, studio_short_name, legal_entity_name, tagline, hero_headline, hero_subheadline, primary_domain, support_email, accent_hex, created_at, updated_at)
        VALUES ('legacy-settings', 'Operator Studio', 'Operator', 'Operator Studio', 'Keep me', 'Keep me', 'Keep me', 'legacy.example', 'owner@legacy.example', '#000000', 1, 1)`);
      await handle.client.execute(`INSERT INTO projects
        (id, slug, name, tagline, summary, created_at, updated_at)
        VALUES ('legacy-real', 'real-work', 'Real Work', 'Real', 'Real', 1, 1)`);
      fs.copyFileSync(path.join(sourceDir, '0006_founder_and_content_origin.sql'), path.join(migrations, '0006_founder_and_content_origin.sql'));
      await ensureDatabaseReady({ handle });
      const rows = await handle.client.execute('SELECT slug, content_origin FROM projects ORDER BY slug');
      expect(rows.rows.map((row) => [row.slug, row.content_origin])).toEqual([
        [REAL_PUBLIC_SLUG, 'github'],
        ['real-work', 'manual'],
      ]);
      const settings = await handle.client.execute('SELECT studio_name, founder_name FROM site_settings WHERE id = ?', ['legacy-settings']);
      expect(settings.rows[0]?.studio_name).toBe('Operator Studio');
      expect(settings.rows[0]?.founder_name).toBe('Mehrshad Hamavandy');
    } finally {
      handle.close();
      try {
        fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
      } catch {
        // Windows can retain the native LibSQL handle briefly after close().
      }
    }
  });

  it('adds founder fields and backfills known fictional projects as demo', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'foundry-founder-migration-'));
    const migrations = path.join(dir, 'drizzle');
    fs.mkdirSync(migrations);
    const sourceDir = path.join(process.cwd(), 'drizzle');
    for (const file of fs.readdirSync(sourceDir).filter((name) => /^000[0-5]_.*\.sql$/.test(name))) {
      fs.copyFileSync(path.join(sourceDir, file), path.join(migrations, file));
    }
    const handle = createDb('file:' + path.join(dir, 'legacy.db').split(path.sep).join('/'));
    try {
      await runMigrations(handle.client, migrations);
      await handle.client.execute(`INSERT INTO site_settings
        (id, studio_name, studio_short_name, legal_entity_name, tagline, hero_headline, hero_subheadline, primary_domain, support_email, accent_hex, created_at, updated_at)
        VALUES ('legacy-settings', 'Legacy', 'Legacy', 'Legacy', 'Legacy', 'Legacy', 'Legacy', 'legacy.example', 'owner@legacy.example', '#000000', 1, 1)`);
      await handle.client.execute(`INSERT INTO projects
        (id, slug, name, tagline, summary, created_at, updated_at)
        VALUES ('legacy-demo', 'edge-pulse', 'Edge Pulse', 'Demo', 'Demo', 1, 1)`);
      await handle.client.execute(`INSERT INTO projects
        (id, slug, name, tagline, summary, created_at, updated_at)
        VALUES ('legacy-real', 'real-work', 'Real Work', 'Real', 'Real', 1, 1)`);
      fs.copyFileSync(path.join(sourceDir, '0006_founder_and_content_origin.sql'), path.join(migrations, '0006_founder_and_content_origin.sql'));
      await runMigrations(handle.client, migrations);
      const settings = await handle.client.execute('SELECT founder_name, founder_role, founder_profile_url FROM site_settings WHERE id = ?', ['legacy-settings']);
      expect(settings.rows[0]?.founder_name).toBe('Mehrshad Hamavandy');
      expect(settings.rows[0]?.founder_role).toBeTruthy();
      expect(settings.rows[0]?.founder_profile_url).toBeTruthy();
      const rows = await handle.client.execute('SELECT slug, content_origin FROM projects ORDER BY slug');
      expect(rows.rows.map((row) => [row.slug, row.content_origin])).toEqual([
        ['edge-pulse', 'demo'],
        ['real-work', 'manual'],
      ]);
    } finally {
      handle.close();
      try {
        fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
      } catch {
        // Windows can retain the native LibSQL handle briefly after close().
      }
    }
  });
});

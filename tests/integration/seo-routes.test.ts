import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { GET as getFeed } from '@/app/changelog.xml/route';
import robots from '@/app/robots';
import sitemap from '@/app/sitemap';
import { getConfig, resetConfigCache } from '@/lib/config';
import { getPublicBaseUrl, getStudioProfile } from '@/lib/content/studio';
import { divisions, projectDocs, projectReleases, projects } from '@/lib/db/schema';
import { resetBlob } from '@/lib/blob';
import { resetDb } from '@/lib/db';
import { resetKv } from '@/lib/kv';
import { seedStudioDatabase } from '@/lib/seed';
import { createHarness, type Harness } from './service-harness';

const BASE_URL = 'https://seo.example.test';
const NOW = Date.UTC(2026, 0, 15, 9, 0, 0);
const previousEnv = {
  DATA_DIR: process.env.DATA_DIR,
  SHOW_DEMO_CONTENT: process.env.SHOW_DEMO_CONTENT,
  APP_BASE_URL: process.env.APP_BASE_URL,
  NODE_ENV: process.env.NODE_ENV,
};
let harness: Harness;
const mutableEnv = process.env as Record<string, string | undefined>;

function deleteEnv(key: string): void {
  delete mutableEnv[key];
}

async function insertProject(
  id: string,
  slug: string,
  overrides: Partial<typeof projects.$inferInsert> = {},
): Promise<void> {
  await harness.db.insert(projects).values({
    id,
    slug,
    name: slug.replaceAll('-', ' ').replace(/\b\w/g, (character) => character.toUpperCase()),
    tagline: 'A real project used by the SEO route tests.',
    summary: 'A real project used by the SEO route tests.',
    status: 'live',
    visibility: 'public',
    contentOrigin: 'manual',
    publishedAt: NOW,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  });
}

async function insertRelease(
  id: string,
  projectId: string,
  version: string,
  title: string,
  overrides: Partial<typeof projectReleases.$inferInsert> = {},
): Promise<void> {
  await harness.db.insert(projectReleases).values({
    id,
    projectId,
    version,
    title,
    releasedAt: NOW,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  });
}

beforeEach(async () => {
  harness = await createHarness();
  await seedStudioDatabase(harness.db, { ownerEmail: 'owner@studio.test' });
  process.env.DATA_DIR = harness.dir;
  process.env.SHOW_DEMO_CONTENT = 'true';
  process.env.APP_BASE_URL = BASE_URL;
  resetConfigCache();
  resetDb();
  resetKv();
  resetBlob();

  const real = await harness.db.select({ id: projects.id }).from(projects).where(eq(projects.slug, 'omnilert-lab'));
  // AD-80: demo, unlisted and private projects are no longer seeded, so the
  // leakage fixtures are created explicitly here.
  await insertProject('prj_demo', 'edge-pulse', { contentOrigin: 'demo' });
  await insertProject('prj_unlisted', 'aether-queue', { visibility: 'unlisted' });
  await insertProject('prj_private', 'quantum-ledger', { visibility: 'private', publishedAt: null });
  const demo = await harness.db.select({ id: projects.id }).from(projects).where(eq(projects.slug, 'edge-pulse'));
  const unlisted = await harness.db.select({ id: projects.id }).from(projects).where(eq(projects.slug, 'aether-queue'));
  const privateProject = await harness.db.select({ id: projects.id }).from(projects).where(eq(projects.slug, 'quantum-ledger'));
  expect(real[0]?.id).toBeTruthy();
  expect(demo[0]?.id).toBeTruthy();
  expect(unlisted[0]?.id).toBeTruthy();
  expect(privateProject[0]?.id).toBeTruthy();

  await insertProject('prj_real_second', 'real-second');
  await insertProject('prj_deleted_public', 'deleted-public', { deletedAt: NOW });
  await insertProject('prj_draft_public', 'draft-public', { status: 'concept', publishedAt: null });
  await harness.db.insert(divisions).values({
    id: 'div_hidden',
    slug: 'hidden',
    name: 'Hidden division',
    shortName: 'Hidden',
    tagline: 'Not public',
    description: 'Not public',
    accentHex: '#000000',
    isPublic: false,
    createdAt: NOW,
    updatedAt: NOW,
  });

  await harness.db.insert(projectDocs).values([
    {
      id: 'doc_real_published',
      projectId: 'prj_real_second',
      slug: 'published',
      title: 'Published document',
      summary: 'Published project documentation.',
      createdAt: NOW,
      updatedAt: NOW,
    },
    {
      id: 'doc_real_unpublished',
      projectId: 'prj_real_second',
      slug: 'unpublished',
      title: 'Unpublished document',
      summary: 'Draft project documentation.',
      isPublished: false,
      createdAt: NOW,
      updatedAt: NOW,
    },
    {
      id: 'doc_demo',
      projectId: demo[0]!.id,
      slug: 'demo-doc',
      title: 'Demo document',
      summary: 'Demo project documentation.',
      createdAt: NOW,
      updatedAt: NOW,
    },
  ]);

  await insertRelease('rel_real', 'prj_real_second', '1.2.3', 'Real <release> & "notes"', {
    addedJson: JSON.stringify(['A real published change']),
    releasedAt: NOW + 1_000,
  });
  await insertRelease('rel_real_unpublished', 'prj_real_second', '1.2.4', 'Unpublished release', {
    isPublished: false,
    releasedAt: NOW + 2_000,
  });
  await insertRelease('rel_demo', demo[0]!.id, '9.9.9', 'Demo release leak', { releasedAt: NOW + 3_000 });
  await insertRelease('rel_private', privateProject[0]!.id, '9.9.8', 'Private release leak', { releasedAt: NOW + 4_000 });
  await insertRelease('rel_unlisted', unlisted[0]!.id, '9.9.7', 'Unlisted release leak', { releasedAt: NOW + 5_000 });
  await insertRelease('rel_deleted', 'prj_deleted_public', '9.9.6', 'Deleted release leak', { releasedAt: NOW + 6_000 });
  await insertRelease('rel_draft', 'prj_draft_public', '9.9.5', 'Draft release leak', { releasedAt: NOW + 7_000 });
});

afterEach(() => {
  resetDb();
  resetKv();
  resetBlob();
  if (previousEnv.DATA_DIR === undefined) delete process.env.DATA_DIR;
  else process.env.DATA_DIR = previousEnv.DATA_DIR;
  if (previousEnv.SHOW_DEMO_CONTENT === undefined) delete process.env.SHOW_DEMO_CONTENT;
  else process.env.SHOW_DEMO_CONTENT = previousEnv.SHOW_DEMO_CONTENT;
  if (previousEnv.APP_BASE_URL === undefined) delete process.env.APP_BASE_URL;
  else process.env.APP_BASE_URL = previousEnv.APP_BASE_URL;
  if (previousEnv.NODE_ENV === undefined) deleteEnv('NODE_ENV');
  else mutableEnv.NODE_ENV = previousEnv.NODE_ENV;
  resetConfigCache();
  harness.close();
});

describe('SEO public origin fallback', () => {
  it('uses the persisted primary domain instead of localhost when APP_BASE_URL is unset', async () => {
    deleteEnv('APP_BASE_URL');
    mutableEnv.NODE_ENV = 'production';
    resetConfigCache();

    expect(getConfig().raw.NODE_ENV).toBe('production');
    expect((await getStudioProfile()).primaryDomain).toBe('omnilert.tech');
    expect(await getPublicBaseUrl()).toBe('https://omnilert.tech/');
    const sitemapEntries = await sitemap();
    expect(sitemapEntries.every((entry) => new URL(entry.url).origin === 'https://omnilert.tech'), sitemapEntries[0]?.url).toBe(true);
    expect((await robots()).sitemap).toBe('https://omnilert.tech/sitemap.xml');
    const xml = await (await getFeed()).text();
    expect(xml).toContain('https://omnilert.tech/projects/real-second/changelog#1.2.3');
    expect(xml).not.toContain('localhost:3000');
  });
});

describe('SEO sitemap', () => {
  it('lists absolute public routes, divisions and published docs without private or demo leakage', async () => {
    const entries = await sitemap();
    const urls = entries.map((entry) => new URL(entry.url));
    const paths = urls.map((url) => url.pathname);

    expect(urls.every((url) => url.origin === BASE_URL)).toBe(true);
    expect(new Set(urls.map((url) => url.href)).size).toBe(urls.length);
    expect(paths).toEqual(expect.arrayContaining([
      '/',
      '/about',
      '/projects',
      '/projects/omnilert-lab',
      '/projects/real-second',
      '/projects/real-second/changelog',
      '/projects/real-second/docs/published',
      '/division/apis',
      '/docs',
      '/docs/api',
      '/docs/getting-started',
      '/changelog',
      '/privacy',
    ]));

    for (const excluded of [
      '/projects/edge-pulse',
      '/projects/aether-queue',
      '/projects/quantum-ledger',
      '/projects/deleted-public',
      '/projects/draft-public',
      '/projects/real-second/docs/unpublished',
      '/division/hidden',
      '/search',
      '/privacy/my-data',
      '/admin',
      '/api',
    ]) {
      expect(paths.some((path) => path === excluded || path.startsWith(excluded + '/')), excluded).toBe(false);
    }
  });
});

describe('SEO robots', () => {
  it('uses the configured sitemap origin and blocks admin, API and private tools', async () => {
    const result = await robots();
    const rules = Array.isArray(result.rules) ? result.rules : [result.rules];
    const wildcard = rules.find((rule) => rule.userAgent === '*');
    const disallow = wildcard?.disallow ?? [];
    const normalized = Array.isArray(disallow) ? disallow : [disallow];

    expect(result.sitemap).toBe(BASE_URL + '/sitemap.xml');
    expect(result.host).toBe('seo.example.test');
    expect(normalized).toEqual(expect.arrayContaining(['/admin', '/api/', '/privacy/my-data']));
  });
});

describe('RSS changelog feed', () => {
  it('uses published real releases, founder identity, escaped XML and absolute canonical links', async () => {
    const response = await getFeed();
    const xml = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('application/rss+xml');
    expect(xml).toContain('<dc:creator>Mehrshad Hamavandy</dc:creator>');
    expect(xml).toContain('Real Second 1.2.3 - Real &lt;release&gt; &amp; &quot;notes&quot;');
    expect(xml).toContain(BASE_URL + '/projects/real-second/changelog#1.2.3');
    expect(xml).toContain('<guid isPermaLink="true">' + BASE_URL + '/projects/real-second/changelog#1.2.3</guid>');

    const links = [...xml.matchAll(/<link>(.*?)<\/link>/g)].map((match) => match[1] ?? '');
    expect(links.length).toBeGreaterThan(0);
    expect(links.every((link) => new URL(link).origin === BASE_URL)).toBe(true);

    for (const leaked of [
      'Demo release leak',
      'Daily salt rotation',
      'Private release leak',
      'Unlisted release leak',
      'Deleted release leak',
      'Draft release leak',
      'Unpublished release',
      'edge-pulse',
      'aether-queue',
      'quantum-ledger',
    ]) {
      expect(xml).not.toContain(leaked);
    }
  });
});

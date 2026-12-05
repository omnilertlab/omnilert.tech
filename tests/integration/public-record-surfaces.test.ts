import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetDb } from '@/lib/db';
import { projects, siteSettings } from '@/lib/db/schema';
import { resetConfigCache } from '@/lib/config';
import { resetBlob } from '@/lib/blob';
import { resetKv } from '@/lib/kv';
import { seedStudioDatabase } from '@/lib/seed';
import { createHarness, type Harness } from './service-harness';

let harness: Harness;
let previousDataDir: string | undefined;
let previousShowDemo: string | undefined;

beforeEach(async () => {
  harness = await createHarness();
  await seedStudioDatabase(harness.db);
  previousDataDir = process.env.DATA_DIR;
  previousShowDemo = process.env.SHOW_DEMO_CONTENT;
  process.env.DATA_DIR = harness.dir;
  process.env.SHOW_DEMO_CONTENT = 'true';
  resetConfigCache();
  resetKv();
  resetBlob();
  resetDb();
  vi.resetModules();
});

afterEach(() => {
  resetDb();
  resetKv();
  resetBlob();
  if (previousDataDir === undefined) delete process.env.DATA_DIR;
  else process.env.DATA_DIR = previousDataDir;
  if (previousShowDemo === undefined) delete process.env.SHOW_DEMO_CONTENT;
  else process.env.SHOW_DEMO_CONTENT = previousShowDemo;
  resetConfigCache();
  harness.close();
});

describe('truthful public record surfaces', () => {
  it('keeps unpublished projects out of addressable agent records', async () => {
    // AD-80: all eight seeded projects are published, so every row is
    // unpublished here to prove the empty-list contract.
    await harness.db.update(projects).set({ publishedAt: null });
    const { listAddressableProjects } = await import('@/lib/content/projects');
    expect(await listAddressableProjects()).toEqual([]);
  });

  it('omits demo fixtures and derived health from the project index', async () => {
    const { GET } = await import('@/app/projects.md/route');
    const response = await GET();
    const body = await response.text();
    expect(response.status).toBe(200);
    expect(body).toContain('OmniLertLab');
    expect(body).not.toContain('Edge Pulse');
    expect(body).not.toMatch(/health|stars|commits \(30d\)|velocity/i);
  });

  it('serves source and publication records without synthetic project scores', async () => {
    const { GET } = await import('@/app/projects/[slug].md/route');
    const { getPublicProject } = await import('@/lib/content/projects');
    const project = await getPublicProject('omnilert-lab');
    const repository = project?.links.find((link) => link.kind === 'repo' || link.kind === 'repository');
    const response = await GET(new Request('http://studio.test/projects/omnilert-lab.md'), {
      params: Promise.resolve({ slug: 'omnilert-lab' }),
    });
    const body = await response.text();
    expect(response.status).toBe(200);
    expect(body).toContain('## Status');
    expect(body).toContain('- status: in_development');
    expect(body).toContain('- stack:');
    expect(body).toContain('## Source');
    expect(body).toContain('- content origin: github');
    expect(body).toContain('- repository: ' + repository?.href);
    expect(body).toContain('- source synced: ');
    expect(body).toContain('## Documentation');
    expect(body).not.toMatch(/health score|stars:|commits \(30d\)|velocity/i);
  });

  it('never serves demo project records to agents even when demo display is enabled', async () => {
    const { GET } = await import('@/app/projects/[slug].md/route');
    const response = await GET(new Request('http://studio.test/projects/edge-pulse.md'), {
      params: Promise.resolve({ slug: 'edge-pulse' }),
    });
    expect(response.status).toBe(404);
  });
});

describe('release feature flag', () => {
  it('disables the studio feed, changelog and project release pages', async () => {
    const settings = await harness.db.select().from(siteSettings).limit(1);
    const flags = JSON.parse(settings[0]?.featureFlagsJson ?? '{}') as Record<string, boolean>;
    flags.releasesEnabled = false;
    await harness.db.update(siteSettings).set({ featureFlagsJson: JSON.stringify(flags) }).where(eq(siteSettings.id, settings[0]!.id));

    const { GET: getFeed } = await import('@/app/changelog.xml/route');
    const { default: ChangelogPage } = await import('@/app/(public)/changelog/page');
    const { default: ReleasesPage } = await import('@/app/(public)/projects/[slug]/changelog/page');

    expect((await getFeed()).status).toBe(404);
    await expect(ChangelogPage()).rejects.toMatchObject({ digest: expect.stringContaining('404') });
    await expect(ReleasesPage({ params: Promise.resolve({ slug: 'omnilert-lab' }) })).rejects.toMatchObject({
      digest: expect.stringContaining('404'),
    });
  });
});

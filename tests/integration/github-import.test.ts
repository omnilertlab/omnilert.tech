import { afterEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { auditLogs, projectRevisions, projects } from '@/lib/db/schema';
import { createGithubClient, GithubError, type GithubClient, type GithubRepo } from '@/lib/github/client';
import { importGithubProject } from '@/lib/github/import';
import { getProjectById, listProjects } from '@/lib/services/projects';
import { createHarness, type Harness } from './service-harness';

let harness: Harness;

afterEach(() => {
  harness?.close();
});

const repo: GithubRepo = {
  id: 42,
  fullName: 'omnilertlab/signal-kit',
  name: 'signal-kit',
  description: 'A small toolkit for inspecting application signals.',
  stars: 17,
  forks: 3,
  openIssues: 2,
  defaultBranch: 'main',
  htmlUrl: 'https://github.com/omnilertlab/signal-kit',
  topics: ['observability', 'typescript'],
  language: 'TypeScript',
  languages: { TypeScript: 8200, CSS: 900 },
  pushedAt: '2026-11-27T12:00:00Z',
};

function clientFor(repository: GithubRepo = repo): GithubClient {
  return {
    getRepo: async () => repository,
    getLatestRelease: async () => null,
    listCommits: async () => [],
    listRepos: async () => [],
  };
}

describe('GitHub repository discovery', () => {
  it('discovers public repositories without exposing private entries', async () => {
    const requests: string[] = [];
    const client = createGithubClient({
      baseUrl: 'https://github-api.test',
      fetch: async (input) => {
        requests.push(input);
        return Response.json([
          {
            id: 1,
            full_name: 'omnilertlab/signal-kit',
            name: 'signal-kit',
            description: 'Inspect signals',
            stargazers_count: 12,
            forks_count: 2,
            open_issues_count: 1,
            language: 'TypeScript',
            topics: ['tools'],
            pushed_at: '2026-11-27T12:00:00Z',
            html_url: 'https://github.com/omnilertlab/signal-kit',
            private: false,
            fork: false,
            archived: false,
          },
          {
            id: 2,
            full_name: 'omnilertlab/private-notes',
            name: 'private-notes',
            private: true,
          },
        ]);
      },
    });

    const discovered = await client.listRepos('omnilertlab');

    expect(requests).toEqual(['https://github-api.test/users/omnilertlab/repos?per_page=100&sort=pushed&type=public']);
    expect(discovered).toHaveLength(1);
    expect(discovered[0]).toMatchObject({
      fullName: 'omnilertlab/signal-kit',
      stars: 12,
      language: 'TypeScript',
      isPrivate: false,
      isFork: false,
      isArchived: false,
    });
  });

  it('rejects invalid owner names before making a request', async () => {
    const client = createGithubClient({ fetch: async () => { throw new Error('must not fetch'); } });
    await expect(client.listRepos('../omnilertlab')).rejects.toBeInstanceOf(GithubError);
  });
});

describe('reviewed GitHub imports', () => {
  it('creates a private concept with real source metadata, a revision and an audit row', async () => {
    harness = await createHarness();

    const imported = await importGithubProject(harness.context, {
      repoSlug: repo.fullName,
      client: clientFor(),
    });

    expect(imported).toMatchObject({
      slug: 'omnilertlab-signal-kit',
      name: 'signal-kit',
      status: 'concept',
      visibility: 'private',
      featured: false,
      contentOrigin: 'github',
      githubRepo: 'omnilertlab/signal-kit',
      githubDefaultBranch: 'main',
      stars: 17,
      forks: 3,
      openIssues: 2,
    });
    expect(JSON.parse(imported.linksJson)).toEqual([
      { label: 'Source code', url: repo.htmlUrl, kind: 'repo' },
    ]);
    expect(JSON.parse(imported.languagesJson)).toEqual(repo.languages);
    expect(JSON.parse(imported.stackJson).map((entry: { name: string }) => entry.name)).toEqual(['TypeScript', 'CSS']);
    expect(imported.descriptionMarkdown).toContain(repo.htmlUrl);
    expect(imported.githubSyncedAt).toBeGreaterThan(0);

    const revisions = await harness.db.select().from(projectRevisions).where(eq(projectRevisions.projectId, imported.id));
    const audits = await harness.db.select().from(auditLogs).where(eq(auditLogs.entityId, imported.id));
    expect(revisions).toHaveLength(1);
    expect(audits.some((entry) => entry.action === 'project.create')).toBe(true);
    expect(await listProjects(harness.db)).not.toContainEqual(expect.objectContaining({ id: imported.id }));
    expect((await getProjectById(harness.db, imported.id))?.visibility).toBe('private');
  });

  it('refuses duplicate repositories instead of creating another project', async () => {
    harness = await createHarness();
    await importGithubProject(harness.context, { repoSlug: repo.fullName, client: clientFor() });

    await expect(importGithubProject(harness.context, {
      repoSlug: repo.fullName,
      client: clientFor(),
    })).rejects.toThrow('already imported');

    const rows = await harness.db.select().from(projects).where(eq(projects.githubRepo, repo.fullName));
    expect(rows).toHaveLength(1);
  });

  it('refuses private repositories even when a token can read them', async () => {
    harness = await createHarness();

    await expect(importGithubProject(harness.context, {
      repoSlug: repo.fullName,
      client: clientFor({ ...repo, isPrivate: true }),
    })).rejects.toThrow('private repositories');

    const rows = await harness.db.select().from(projects).where(eq(projects.githubRepo, repo.fullName));
    expect(rows).toHaveLength(0);
  });
});

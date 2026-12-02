import 'server-only';

import { eq } from 'drizzle-orm';
import { projects } from '@/lib/db/schema';
import {
  createGithubClient,
  parseRepoSlug,
  type GithubClient,
} from '@/lib/github/client';
import { conflict, validationError } from '@/lib/services/errors';
import { nowMs, type ServiceContext } from '@/lib/services/context';
import { createProject, type ProjectRow } from '@/lib/services/projects';

export function projectSlugForRepo(fullName: string): string {
  return fullName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/g, '');
}

function importedDescription(repoName: string, description: string): string {
  const summary = description.trim();
  if (summary.length > 0) return summary.slice(0, 2000);
  return 'Source code and repository metadata for ' + repoName + '.';
}

function importedMarkdown(fullName: string, htmlUrl: string, description: string): string {
  return [
    '## Source repository',
    '',
    'Imported from [' + fullName + '](' + htmlUrl + ').',
    '',
    description.trim() || 'Repository metadata is available on GitHub.',
    '',
    '_Private draft. Review and edit this project story before publishing._',
  ].join('\n');
}

/** Imports public repository metadata as a private concept for human review. */
export async function importGithubProject(
  context: ServiceContext,
  input: {
    readonly repoSlug: string;
    readonly divisionId?: string | null;
    readonly client?: GithubClient;
    readonly token?: string | undefined;
  },
): Promise<ProjectRow> {
  const requested = parseRepoSlug(input.repoSlug);
  const client = input.client ?? createGithubClient({ token: input.token });
  const repo = await client.getRepo(input.repoSlug);
  if (repo.isPrivate === true) throw validationError('private repositories cannot be imported');
  if (repo.fullName.toLowerCase() !== (requested.owner + '/' + requested.name).toLowerCase()) {
    throw validationError('GitHub returned a different repository than requested');
  }
  if (repo.htmlUrl !== 'https://github.com/' + repo.fullName) {
    throw validationError('GitHub returned an unexpected repository URL');
  }

  const existing = await context.db
    .select({ id: projects.id })
    .from(projects)
    .where(eq(projects.githubRepo, repo.fullName))
    .limit(1);
  if (existing[0]) throw conflict('repository already imported: ' + repo.fullName, { repo: repo.fullName });

  const slug = projectSlugForRepo(repo.fullName);
  if (slug.length < 2) throw validationError('repository name cannot produce a valid project slug');
  const description = importedDescription(repo.name, repo.description);
  const topics = repo.topics
    .map((topic) => topic.trim().toLowerCase())
    .filter((topic) => topic.length > 0 && topic.length <= 40)
    .slice(0, 24);
  const languages = Object.entries(repo.languages).slice(0, 40);
  const stack = Object.keys(repo.languages).slice(0, 12).map((name) => ({
    name,
    version: '',
    role: 'Language',
  }));

  return createProject(context, {
    slug,
    name: repo.name,
    tagline: description.slice(0, 200),
    summary: description,
    descriptionMarkdown: importedMarkdown(repo.fullName, repo.htmlUrl, repo.description),
    divisionId: input.divisionId ?? null,
    status: 'concept',
    visibility: 'private',
    featured: false,
    contentOrigin: 'github',
    githubRepo: repo.fullName,
    githubSyncedAt: nowMs(context),
    githubDefaultBranch: repo.defaultBranch,
    stars: repo.stars,
    forks: repo.forks,
    openIssues: repo.openIssues,
    languagesJson: JSON.stringify(Object.fromEntries(languages)),
    stackJson: JSON.stringify(stack),
    tagsJson: JSON.stringify(topics),
    tags: topics,
    linksJson: JSON.stringify([{ label: 'Source code', url: repo.htmlUrl, kind: 'repo' }]),
  });
}

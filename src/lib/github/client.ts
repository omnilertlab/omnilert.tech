import 'server-only';
import { checkUrlSafety } from '@/lib/security/ssrf';

/**
 * Minimal GitHub REST client ([WHK-1], [AI-8]).
 *
 * Real HTTP, no facade: the fetch implementation is injected, the token is
 * optional (public repos work unauthenticated), and every response is validated
 * before it reaches the sync logic. Offline tests inject a fetch that returns
 * recordings, so nothing here needs the network.
 */

export const GITHUB_API_BASE = 'https://api.github.com';
export const GITHUB_TIMEOUT_MS = 10_000;

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface GithubRepo {
  readonly id: number;
  readonly fullName: string;
  readonly name: string;
  readonly description: string;
  readonly stars: number;
  readonly forks: number;
  readonly openIssues: number;
  readonly defaultBranch: string;
  readonly htmlUrl: string;
  readonly topics: readonly string[];
  readonly language: string | null;
  readonly languages: Readonly<Record<string, number>>;
  readonly pushedAt: string | null;
  readonly isPrivate?: boolean;
}

export interface GithubRepoSummary {
  readonly id: number;
  readonly fullName: string;
  readonly name: string;
  readonly description: string;
  readonly stars: number;
  readonly forks: number;
  readonly openIssues: number;
  readonly htmlUrl: string;
  readonly language: string | null;
  readonly topics: readonly string[];
  readonly pushedAt: string | null;
  readonly isPrivate: boolean;
  readonly isFork: boolean;
  readonly isArchived: boolean;
}

export interface GithubRelease {
  readonly tagName: string;
  readonly name: string;
  readonly body: string;
  readonly publishedAt: string | null;
  readonly prerelease: boolean;
}

export interface GithubCommit {
  readonly sha: string;
  readonly date: string;
}

export interface GithubClient {
  getRepo(repo: string): Promise<GithubRepo>;
  getLatestRelease(repo: string): Promise<GithubRelease | null>;
  listCommits(repo: string, sinceIso: string): Promise<GithubCommit[]>;
  listRepos(owner: string): Promise<GithubRepoSummary[]>;
}

export class GithubError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'GithubError';
    this.status = status;
  }
}

export interface GithubClientOptions {
  readonly token?: string | undefined;
  readonly fetch?: FetchLike;
  readonly baseUrl?: string;
  /** Injected clock for the commit window ([AI-8]). */
  readonly now?: () => number;
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
}

function asNumber(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

/** 'owner/name' with no scheme, spaces or traversal; GitHub rejects anything else. */
export function parseRepoSlug(value: string): { owner: string; name: string } {
  const match = /^([A-Za-z0-9](?:[A-Za-z0-9._-]{0,38}))\/([A-Za-z0-9._-]{1,100})$/.exec(value.trim());
  if (!match || match[1] === undefined || match[2] === undefined) {
    throw new GithubError(400, 'invalid repository slug: ' + value);
  }
  return { owner: match[1], name: match[2] };
}

export function parseGithubOwner(value: string): string {
  const owner = value.trim();
  if (!/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/.test(owner)) {
    throw new GithubError(400, 'invalid GitHub owner: ' + value);
  }
  return owner;
}

export function createGithubClient(options: GithubClientOptions = {}): GithubClient {
  const fetchImpl: FetchLike = options.fetch ?? ((input, init) => fetch(input, init));
  const baseUrl = (options.baseUrl ?? GITHUB_API_BASE).replace(/\/$/, '');

  async function request(path: string): Promise<unknown> {
    const url = baseUrl + path;
    const safety = checkUrlSafety(url);
    if (!safety.safe) throw new GithubError(400, 'refusing GitHub request: ' + safety.reason);
    const headers: Record<string, string> = {
      accept: 'application/vnd.github+json',
      'user-agent': 'Atelier-Foundry-Sync/1',
      'x-github-api-version': '2022-11-28',
    };
    if (options.token !== undefined && options.token.length > 0) headers.authorization = 'Bearer ' + options.token;
    let response: Response;
    try {
      response = await fetchImpl(url, { headers, signal: AbortSignal.timeout(GITHUB_TIMEOUT_MS) });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new GithubError(0, 'GitHub request failed: ' + message);
    }
    if (!response.ok) throw new GithubError(response.status, 'GitHub responded ' + String(response.status) + ' for ' + path);
    return (await response.json()) as unknown;
  }

  return {
    async getRepo(repo: string): Promise<GithubRepo> {
      const { owner, name } = parseRepoSlug(repo);
      const body = asRecord(await request('/repos/' + owner + '/' + name));
      const languagesBody = asRecord(await request('/repos/' + owner + '/' + name + '/languages'));
      const languages: Record<string, number> = {};
      for (const [key, value] of Object.entries(languagesBody)) languages[key] = asNumber(value);
      const topics = Array.isArray(body.topics) ? body.topics.map((topic) => String(topic)) : [];
      return {
        id: asNumber(body.id),
        fullName: asString(body.full_name),
        name: asString(body.name),
        description: asString(body.description),
        stars: asNumber(body.stargazers_count),
        forks: asNumber(body.forks_count),
        openIssues: asNumber(body.open_issues_count),
        defaultBranch: asString(body.default_branch) || 'main',
        htmlUrl: asString(body.html_url),
        topics,
        language: typeof body.language === 'string' ? body.language : null,
        languages,
        pushedAt: typeof body.pushed_at === 'string' ? body.pushed_at : null,
        isPrivate: body.private === true,
      };
    },

    async listRepos(owner: string): Promise<GithubRepoSummary[]> {
      const parsedOwner = parseGithubOwner(owner);
      const body = await request('/users/' + parsedOwner + '/repos?per_page=100&sort=pushed&type=public');
      if (!Array.isArray(body)) return [];
      return body.map((entry) => {
        const record = asRecord(entry);
        const topics = Array.isArray(record.topics) ? record.topics.map((topic) => String(topic)) : [];
        return {
          id: asNumber(record.id),
          fullName: asString(record.full_name),
          name: asString(record.name),
          description: asString(record.description),
          stars: asNumber(record.stargazers_count),
          forks: asNumber(record.forks_count),
          openIssues: asNumber(record.open_issues_count),
          htmlUrl: asString(record.html_url),
          language: typeof record.language === 'string' ? record.language : null,
          topics,
          pushedAt: typeof record.pushed_at === 'string' ? record.pushed_at : null,
          isPrivate: record.private === true,
          isFork: record.fork === true,
          isArchived: record.archived === true,
        };
      }).filter((repository) => !repository.isPrivate && repository.fullName.length > 0);
    },

    async getLatestRelease(repo: string): Promise<GithubRelease | null> {
      const { owner, name } = parseRepoSlug(repo);
      try {
        const body = asRecord(await request('/repos/' + owner + '/' + name + '/releases/latest'));
        return {
          tagName: asString(body.tag_name),
          name: asString(body.name) || asString(body.tag_name),
          body: asString(body.body).slice(0, 20_000),
          publishedAt: typeof body.published_at === 'string' ? body.published_at : null,
          prerelease: body.prerelease === true,
        };
      } catch (error) {
        // A repository with no releases answers 404; that is not an error.
        if (error instanceof GithubError && error.status === 404) return null;
        throw error;
      }
    },

    async listCommits(repo: string, sinceIso: string): Promise<GithubCommit[]> {
      const { owner, name } = parseRepoSlug(repo);
      const body = await request('/repos/' + owner + '/' + name + '/commits?since=' + encodeURIComponent(sinceIso) + '&per_page=100');
      if (!Array.isArray(body)) return [];
      return body.map((entry) => {
        const record = asRecord(entry);
        const commit = asRecord(record.commit);
        const author = asRecord(commit.author);
        return { sha: asString(record.sha), date: asString(author.date) };
      });
    },
  };
}

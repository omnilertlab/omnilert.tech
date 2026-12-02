import 'server-only';
import { listPublicProjects, type ProjectFilters, type PublicProject } from '@/lib/content/projects';

/**
 * Search index ([SRCH-*]).
 *
 * One shape, two consumers: `/api/search-index` serves exactly these documents,
 * and the public `/search` page filters the same fields. The index is built from
 * the public project list only, so it can never leak a private or unlisted
 * project that the page would not show.
 */

export const SEARCH_INDEX_VERSION = '1';

export interface SearchDocument {
  readonly id: string;
  readonly slug: string;
  readonly url: string;
  readonly title: string;
  readonly tagline: string;
  readonly summary: string;
  readonly tags: readonly string[];
  readonly division: string | null;
  readonly status: string;
  readonly featured: boolean;
  /** Everything a query is matched against, pre-lowercased. */
  readonly haystack: string;
}

export interface SearchIndex {
  readonly version: string;
  readonly generatedAt: number;
  readonly count: number;
  readonly documents: readonly SearchDocument[];
}

/** Fields the public page searches, in the order weights are described. */
export const SEARCH_FIELDS = ['title', 'tagline', 'summary', 'tags', 'division'] as const;

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.map((entry) => String(entry)) : [];
}

/** Converts one public project into an index document. */
export function toSearchDocument(project: PublicProject): SearchDocument {
  const tags = asStringArray((project as unknown as { tags?: unknown }).tags);
  const division = typeof (project as unknown as { divisionName?: unknown }).divisionName === 'string'
    ? String((project as unknown as { divisionName?: unknown }).divisionName)
    : null;
  return {
    id: project.id,
    slug: project.slug,
    url: '/projects/' + project.slug,
    title: project.name,
    tagline: project.tagline,
    summary: project.summary,
    tags,
    division,
    status: String(project.status),
    featured: project.featured === true,
    haystack: [project.name, project.tagline, project.summary, tags.join(' '), division ?? ''].join(' ').toLowerCase(),
  };
}

/** Builds the index from the public project list. */
export async function buildSearchIndex(now: number, filters: ProjectFilters = {}): Promise<SearchIndex> {
  const projects = await listPublicProjects({ ...filters, excludeDemo: true, docsEnabled: false, releasesEnabled: false });
  const documents = projects.map(toSearchDocument);
  return { version: SEARCH_INDEX_VERSION, generatedAt: now, count: documents.length, documents };
}

/** Same matching rule the search page uses: every term must appear. */
export function searchDocuments(index: SearchIndex, query: string): SearchDocument[] {
  const terms = query.trim().toLowerCase().split(/\s+/).filter((term) => term.length > 0);
  if (terms.length === 0) return [];
  return index.documents.filter((document) => terms.every((term) => document.haystack.includes(term)));
}

/** Deterministic ETag for a built index (strong, content-derived). */
export function searchIndexEtag(index: SearchIndex): string {
  const documents = index.documents.map((document) => document.id + ':' + document.title + ':' + document.tags.join(',')).join('|');
  let hash = 0;
  for (let position = 0; position < documents.length; position += 1) {
    hash = (hash * 31 + documents.charCodeAt(position)) | 0;
  }
  return 'W/"' + SEARCH_INDEX_VERSION + '-' + String(index.count) + '-' + (hash >>> 0).toString(16) + '"';
}

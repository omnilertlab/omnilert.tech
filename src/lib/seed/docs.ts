/**
 * Seeded documentation pages ([PRJ-7]).
 *
 * AD-80: emptied — every seeded doc belonged to a deleted demo project.
 * Real project docs are added only when real content exists; empty states
 * already cover the empty case.
 */
import type { NewProjectDocRow } from '@/lib/db/schema';
import { estimateTokens, tokenEstimate } from '@/lib/math';
import { SEED_PROJECTS } from '@/lib/seed/sample-projects';

export interface SeedDoc {
  readonly projectSlug: string;
  readonly slug: string;
  readonly title: string;
  readonly summary: string;
  readonly section: 'guide' | 'reference' | 'concept' | 'operations';
  readonly versionTag: string;
  readonly sortOrder: number;
  readonly bodyMarkdown: string;
}

const SECTION_TITLES = ['Overview', 'Setup', 'Usage', 'Operations'] as const;

/** Renders a doc body with stable section headings. */
function body(title: string, paragraphs: readonly string[]): string {
  const sections = paragraphs
    .map((text, index) => '## ' + (SECTION_TITLES[index % SECTION_TITLES.length] ?? 'Details') + '\n\n' + text)
    .join('\n\n');
  return '# ' + title + '\n\n' + sections + '\n';
}

export const SEED_DOCS: readonly SeedDoc[] = [];

/** Builds the project_docs rows for a seed run (published, with token estimates). */
export function buildDocRows(projectIdBySlug: ReadonlyMap<string, string>, now: number): NewProjectDocRow[] {
  const rows: NewProjectDocRow[] = [];
  SEED_DOCS.forEach((doc, index) => {
    const projectId = projectIdBySlug.get(doc.projectSlug);
    if (!projectId) return;
    rows.push({
      id: 'doc_' + String(index + 1).padStart(3, '0') + '_' + doc.slug,
      projectId,
      slug: doc.slug,
      title: doc.title,
      summary: doc.summary,
      bodyMarkdown: doc.bodyMarkdown,
      section: doc.section,
      versionTag: doc.versionTag,
      isPublished: true,
      sortOrder: doc.sortOrder,
      tokenEstimate: tokenEstimate(doc.bodyMarkdown),
      createdAt: now - 120 * 86_400_000,
      updatedAt: now,
    });
  });
  return rows;
}

/** Number of seeded documentation pages. */
export function seededDocCount(): number {
  return SEED_DOCS.length;
}

/** Seed integrity guard: every doc must point at a seeded project. */
export function assertDocsMatchProjects(): void {
  const slugs = new Set(SEED_PROJECTS.map((project) => project.slug));
  for (const doc of SEED_DOCS) {
    if (!slugs.has(doc.projectSlug)) throw new Error('seed doc references unknown project: ' + doc.projectSlug);
  }
}

/** Sum of every seeded doc token estimate (used by the agent Markdown budget). */
export function seededDocTokenTotal(): number {
  return SEED_DOCS.reduce((total, doc) => total + estimateTokens(doc.bodyMarkdown), 0);
}

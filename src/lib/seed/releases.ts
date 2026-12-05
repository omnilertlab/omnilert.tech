/**
 * Seeded releases ([PRJ-8]).
 *
 * AD-80: emptied — every seeded release belonged to a deleted demo project.
 * Real releases are added only when a real version ships.
 */
import type { NewProjectReleaseRow } from '@/lib/db/schema';

export interface SeedRelease {
  readonly projectSlug: string;
  readonly version: string;
  readonly title: string;
  readonly daysAgo: number;
  readonly isPrerelease: boolean;
  readonly added: readonly string[];
  readonly changed: readonly string[];
  readonly fixed: readonly string[];
  readonly security: readonly string[];
  readonly breaking: readonly string[];
}

export const SEED_RELEASES: readonly SeedRelease[] = [];

/** Renders the categorised change lists as release-note Markdown. */
function releaseBody(release: SeedRelease): string {
  const groups: [string, readonly string[]][] = [
    ['Added', release.added],
    ['Changed', release.changed],
    ['Fixed', release.fixed],
    ['Security', release.security],
    ['Breaking', release.breaking],
  ];
  return groups
    .filter(([, items]) => items.length > 0)
    .map(([heading, items]) => '### ' + heading + '\n\n' + items.map((item) => '- ' + item).join('\n'))
    .join('\n\n');
}

/** Builds project_releases rows for a seed run. */
export function buildReleaseRows(projectIdBySlug: ReadonlyMap<string, string>, now: number): NewProjectReleaseRow[] {
  const rows: NewProjectReleaseRow[] = [];
  SEED_RELEASES.forEach((release, index) => {
    const projectId = projectIdBySlug.get(release.projectSlug);
    if (!projectId) return;
    const releasedAt = now - release.daysAgo * 86_400_000;
    rows.push({
      id: 'rel_' + String(index + 1).padStart(3, '0') + '_' + release.version.replace(/[^0-9a-z]/gi, ''),
      projectId,
      version: release.version,
      title: release.title,
      bodyMarkdown: releaseBody(release),
      addedJson: JSON.stringify(release.added),
      changedJson: JSON.stringify(release.changed),
      fixedJson: JSON.stringify(release.fixed),
      securityJson: JSON.stringify(release.security),
      breakingJson: JSON.stringify(release.breaking),
      isPrerelease: release.isPrerelease,
      isPublished: true,
      compareUrl: 'https://github.com/atelier-foundry/' + release.projectSlug + '/compare/v' + release.version,
      releasedAt,
      createdAt: releasedAt,
      updatedAt: releasedAt,
    });
  });
  return rows;
}

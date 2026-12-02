import { describe, expect, it } from 'vitest';
import { aggregate, filterProjects, type ExplorerProject } from '@/lib/tools/stack-explorer';

function project(overrides: Partial<ExplorerProject> = {}): ExplorerProject {
  return {
    slug: 'alpha',
    name: 'Alpha',
    tagline: 'A published project.',
    status: 'live',
    divisionSlug: 'infrastructure',
    divisionName: 'Infrastructure',
    stack: ['TypeScript'],
    languages: [{ name: 'TypeScript', percentage: 100 }],
    tags: ['infrastructure'],
    docsCount: 2,
    releasesCount: 3,
    hasArchitecture: true,
    ...overrides,
  };
}

describe('truthful stack explorer records', () => {
  it('aggregates only published documentation, release and architecture records', () => {
    expect(aggregate([
      project(),
      project({ slug: 'beta', name: 'Beta', docsCount: 1, releasesCount: 0, hasArchitecture: false }),
    ])).toEqual({
      projectCount: 2,
      documentedProjects: 2,
      totalDocs: 3,
      releasedProjects: 1,
      totalReleases: 3,
      architectureCount: 1,
    });
  });

  it('does not expose popularity, uptime, commit or derived health aggregates', () => {
    const totals = aggregate([project()]);
    for (const unsupported of ['totalStars', 'totalForks', 'totalOpenIssues', 'totalCommits30d', 'meanHealth', 'meanUptime', 'medianStars', 'meanCommits', 'gradeHistogram']) {
      expect(totals).not.toHaveProperty(unsupported);
    }
  });

  it('keeps language, division, status and text filtering over the same records', () => {
    const projects = [
      project(),
      project({ slug: 'beta', name: 'Beta', divisionSlug: 'labs', languages: [{ name: 'Rust', percentage: 100 }], tags: ['research'] }),
    ];
    expect(filterProjects(projects, { languages: ['Rust'], divisions: [], statuses: [], query: 'research' }).map((entry) => entry.slug)).toEqual(['beta']);
  });
});

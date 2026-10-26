/**
 * Cache tag vocabulary shared by the services and `src/lib/cache.ts`.
 *
 * A tag names a *collection* that a mutation invalidates; keys embed the tag plus
 * the resource scope, so one `invalidateTags(['project:slug:foo'])` call drops
 * every cached projection of that project.
 */

export const TAGS = {
  sitesettings: 'settings:site',
  projectList: 'project:list',
  project: (id: string): string => 'project:id:' + id,
  projectSlug: (slug: string): string => 'project:slug:' + slug,
  docs: (projectId: string): string => 'docs:project:' + projectId,
  /** Studio guides have no project, so they invalidate on their own tag ([PUB-11]). */
  guides: 'docs:guides',
  releases: (projectId: string): string => 'releases:project:' + projectId,
  roadmap: (projectId: string): string => 'roadmap:project:' + projectId,
  revisions: (projectId: string): string => 'revisions:project:' + projectId,
  publishing: 'publishing:schedule',
} as const;

/** Public (anonymous-safe) tag set for a project row. */
export function publicTagsFor(input: { id: string; slug: string }): string[] {
  return [TAGS.projectList, TAGS.project(input.id), TAGS.projectSlug(input.slug)];
}

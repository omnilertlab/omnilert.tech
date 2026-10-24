/**
 * Legal lifecycle transitions ([PRJ-3], [PRJ-4]).
 *
 * The brief requires that a project can only move to a state that makes sense
 * for its current one: a draft cannot jump straight to `deprecated`, an archived
 * project becomes read-only until it is restored, and a soft-deleted project is
 * unreachable. Keeping the table in one exported const means the admin UI, the
 * HTTP layer and the tests all read the same rules.
 */
import type { ProjectStatus, ProjectVisibility } from '@/lib/db/schema';

/** Statuses a project may move to from each status. */
export const PROJECT_STATUS_TRANSITIONS: Readonly<Record<ProjectStatus, readonly ProjectStatus[]>> = {
  concept: ['in_development', 'archived'],
  in_development: ['alpha', 'beta', 'concept', 'archived'],
  alpha: ['beta', 'in_development', 'maintenance', 'archived'],
  beta: ['live', 'alpha', 'in_development', 'archived'],
  live: ['maintenance', 'deprecated', 'beta', 'archived'],
  maintenance: ['live', 'deprecated', 'archived'],
  deprecated: ['maintenance', 'archived'],
  archived: ['concept', 'in_development', 'live'],
};

/** Visibilities a project may move to from each visibility. */
export const PROJECT_VISIBILITY_TRANSITIONS: Readonly<Record<ProjectVisibility, readonly ProjectVisibility[]>> = {
  private: ['unlisted', 'public', 'password_protected'],
  unlisted: ['public', 'private', 'password_protected'],
  password_protected: ['unlisted', 'private', 'public'],
  public: ['unlisted', 'private', 'password_protected'],
};

/** True when `from -> to` is allowed (a no-op transition is always allowed). */
export function canTransitionStatus(from: ProjectStatus, to: ProjectStatus): boolean {
  if (from === to) return true;
  return PROJECT_STATUS_TRANSITIONS[from].includes(to);
}

/** True when `from -> to` is an allowed visibility change. */
export function canTransitionVisibility(from: ProjectVisibility, to: ProjectVisibility): boolean {
  if (from === to) return true;
  return PROJECT_VISIBILITY_TRANSITIONS[from].includes(to);
}

/** Statuses that are visible to anonymous visitors when visibility allows it. */
export const PUBLICLY_LISTABLE_STATUSES: readonly ProjectStatus[] = [
  'alpha',
  'beta',
  'live',
  'maintenance',
  'deprecated',
];

/** True when a project in this state may appear in public listings ([AUD-DAT-2]). */
export function isPubliclyListable(status: ProjectStatus, visibility: ProjectVisibility): boolean {
  return visibility === 'public' && PUBLICLY_LISTABLE_STATUSES.includes(status);
}

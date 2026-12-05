/**
 * Seeded roadmap milestones ([PRJ-9]).
 *
 * AD-80: emptied — every seeded milestone belonged to a deleted demo project.
 * Quarters are labels rather than dates, so the board stays stable over time.
 */
import type { NewProjectRoadmapItemRow, RoadmapStatus } from '@/lib/db/schema';

export interface SeedRoadmapItem {
  readonly projectSlug: string;
  readonly title: string;
  readonly description: string;
  readonly daysOffset: number;
  readonly status: RoadmapStatus;
  readonly quarterLabel: string;
  readonly priority: number;
  readonly isPublic: boolean;
}

export const SEED_ROADMAP_ITEMS: readonly SeedRoadmapItem[] = [];

/** Builds project_roadmap_items rows for a seed run. */
export function buildRoadmapRows(projectIdBySlug: ReadonlyMap<string, string>, now: number): NewProjectRoadmapItemRow[] {
  const rows: NewProjectRoadmapItemRow[] = [];
  SEED_ROADMAP_ITEMS.forEach((item, index) => {
    const projectId = projectIdBySlug.get(item.projectSlug);
    if (!projectId) return;
    const targetDate = now + item.daysOffset * 86_400_000;
    rows.push({
      id: 'rm_' + String(index + 1).padStart(3, '0'),
      projectId,
      title: item.title,
      description: item.description,
      status: item.status,
      quarterLabel: item.quarterLabel,
      priority: item.priority,
      isPublic: item.isPublic,
      releaseId: null,
      sortOrder: index + 1,
      targetDate,
      shippedAt: item.status === 'shipped' ? targetDate : null,
      createdAt: now - 90 * 86_400_000,
      updatedAt: now,
    });
  });
  return rows;
}

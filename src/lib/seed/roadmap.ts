/**
 * Seeded roadmap milestones ([PRJ-9]): 20 items across the portfolio.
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

export const SEED_ROADMAP_ITEMS: readonly SeedRoadmapItem[] = [
  {
    projectSlug: 'aether-queue',
    title: 'Sharded log segments',
    description: 'Split the append-only log by tenant so compaction is parallel.',
    daysOffset: -30,
    status: 'shipped',
    quarterLabel: '2025-Q3',
    priority: 1,
    isPublic: true,
  },
  {
    projectSlug: 'aether-queue',
    title: 'Scheduled jobs',
    description: 'Cron-style scheduling with the same at-least-once guarantees.',
    daysOffset: -5,
    status: 'in_progress',
    quarterLabel: '2025-Q4',
    priority: 1,
    isPublic: true,
  },
  {
    projectSlug: 'aether-queue',
    title: 'Admin console',
    description: 'Read-only queue inspector with replay controls.',
    daysOffset: 60,
    status: 'planned',
    quarterLabel: '2026-Q1',
    priority: 2,
    isPublic: true,
  },
  {
    projectSlug: 'chronicle-db',
    title: 'Vectorised scans',
    description: 'Columnar decode path for analytical queries.',
    daysOffset: -15,
    status: 'shipped',
    quarterLabel: '2025-Q3',
    priority: 1,
    isPublic: true,
  },
  {
    projectSlug: 'chronicle-db',
    title: 'Encrypted pages',
    description: 'Per-page AES-256-GCM with envelope key rotation.',
    daysOffset: 20,
    status: 'in_progress',
    quarterLabel: '2025-Q4',
    priority: 1,
    isPublic: true,
  },
  {
    projectSlug: 'chronicle-db',
    title: 'WASM build',
    description: 'Run Chronicle in the browser for local-first apps.',
    daysOffset: 90,
    status: 'planned',
    quarterLabel: '2026-Q1',
    priority: 2,
    isPublic: true,
  },
  {
    projectSlug: 'specter-eval',
    title: 'Rubric editor',
    description: 'Visual editor that compiles to a deterministic scorer.',
    daysOffset: -20,
    status: 'shipped',
    quarterLabel: '2025-Q3',
    priority: 1,
    isPublic: true,
  },
  {
    projectSlug: 'specter-eval',
    title: 'Parallel runners',
    description: 'Shard large datasets across runners with cost ceilings.',
    daysOffset: 30,
    status: 'in_progress',
    quarterLabel: '2025-Q4',
    priority: 1,
    isPublic: true,
  },
  {
    projectSlug: 'specter-eval',
    title: 'Human review queue',
    description: 'Sample low-confidence cases for human labelling.',
    daysOffset: 120,
    status: 'planned',
    quarterLabel: '2026-Q1',
    priority: 2,
    isPublic: true,
  },
  {
    projectSlug: 'lattice-ui',
    title: 'Density modes',
    description: 'Compact and comfortable spacing tokens.',
    daysOffset: -18,
    status: 'shipped',
    quarterLabel: '2025-Q3',
    priority: 1,
    isPublic: true,
  },
  {
    projectSlug: 'lattice-ui',
    title: 'Data table primitives',
    description: 'Virtualised table with keyboard selection.',
    daysOffset: 45,
    status: 'in_progress',
    quarterLabel: '2025-Q4',
    priority: 1,
    isPublic: true,
  },
  {
    projectSlug: 'lattice-ui',
    title: 'Motion tokens',
    description: 'Standardised easing and duration tokens.',
    daysOffset: 75,
    status: 'paused',
    quarterLabel: '2026-Q1',
    priority: 3,
    isPublic: true,
  },
  {
    projectSlug: 'wireframe-mcp',
    title: 'Screenshot to layout',
    description: 'Accept a screenshot and return a validated layout proposal.',
    daysOffset: -6,
    status: 'in_progress',
    quarterLabel: '2025-Q4',
    priority: 1,
    isPublic: true,
  },
  {
    projectSlug: 'wireframe-mcp',
    title: 'Figma bridge',
    description: 'Read a Figma frame and emit matching wireframe regions.',
    daysOffset: 80,
    status: 'planned',
    quarterLabel: '2026-Q1',
    priority: 2,
    isPublic: true,
  },
  {
    projectSlug: 'wireframe-mcp',
    title: 'Token budget mode',
    description: 'Return the smallest layout description that still fits a budget.',
    daysOffset: 110,
    status: 'planned',
    quarterLabel: '2026-Q2',
    priority: 3,
    isPublic: false,
  },
  {
    projectSlug: 'vaulthouse',
    title: 'Index rotation',
    description: 'Rotate blind-index keys without downtime.',
    daysOffset: -26,
    status: 'shipped',
    quarterLabel: '2025-Q3',
    priority: 1,
    isPublic: true,
  },
  {
    projectSlug: 'vaulthouse',
    title: 'Hardware-backed keys',
    description: 'Integrate with KMS-backed key material.',
    daysOffset: 80,
    status: 'planned',
    quarterLabel: '2026-Q1',
    priority: 2,
    isPublic: false,
  },
  {
    projectSlug: 'edge-pulse',
    title: 'Digest email',
    description: 'Weekly digest generated from rollups only.',
    daysOffset: -3,
    status: 'in_progress',
    quarterLabel: '2025-Q4',
    priority: 1,
    isPublic: true,
  },
  {
    projectSlug: 'edge-pulse',
    title: 'Goal tracking',
    description: 'Declare goals and track daily progress on rollups.',
    daysOffset: 65,
    status: 'planned',
    quarterLabel: '2026-Q1',
    priority: 2,
    isPublic: true,
  },
  {
    projectSlug: 'foundry-blueprint',
    title: 'Agent contract export',
    description: 'Publish a compact contract summary sized for a fixed token budget.',
    daysOffset: 45,
    status: 'in_progress',
    quarterLabel: '2025-Q4',
    priority: 1,
    isPublic: true,
  },
];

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

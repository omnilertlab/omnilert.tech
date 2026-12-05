/**
 * Seeded inter-project relationships ([REL-1], [REL-3]).
 *
 * AD-80: emptied — no verifiable inter-project relationship exists between the
 * real projects. Edges are authored source -> target; the inverse direction is
 * derived at read time by `resolveBidirectionalEdges()`.
 */
import type { NewProjectRelationshipRow } from '@/lib/db/schema';

export interface SeedRelationship {
  readonly sourceSlug: string;
  readonly targetSlug: string;
  readonly kind: RelationshipKind;
  readonly label: string;
  readonly sortOrder: number;
}

export type RelationshipKind = 'powers' | 'depends_on' | 'companion_to' | 'succeeded_by' | 'shared_core' | 'spin_off_of';

/** Inverse label for each stored direction ([REL-3]). */
export const INVERSE_RELATION_KINDS: Readonly<Record<RelationshipKind, RelationshipKind>> = {
  powers: 'depends_on',
  depends_on: 'powers',
  companion_to: 'companion_to',
  succeeded_by: 'spin_off_of',
  spin_off_of: 'succeeded_by',
  shared_core: 'shared_core',
};

/** The two edge kinds that read the same from either side ([REL-3]). */
export const SYMMETRIC_RELATION_KINDS: readonly RelationshipKind[] = ['companion_to', 'shared_core'];

/** Reverses a kind; guaranteed involutive by `INVERSE_RELATION_KINDS` ([REL-3]). */
export function inverseKind(kind: RelationshipKind): RelationshipKind {
  return INVERSE_RELATION_KINDS[kind];
}

export const SEED_RELATIONSHIPS: readonly SeedRelationship[] = [];

/** Builds project_relationships rows; rejects self-links and duplicate pairs ([REL-2]). */
export function buildRelationshipRows(projectIdBySlug: ReadonlyMap<string, string>, now: number): NewProjectRelationshipRow[] {
  const rows: NewProjectRelationshipRow[] = [];
  const seen = new Set<string>();
  SEED_RELATIONSHIPS.forEach((relationship, index) => {
    if (relationship.sourceSlug === relationship.targetSlug) throw new Error('self-link rejected: ' + relationship.sourceSlug);
    const sourceProjectId = projectIdBySlug.get(relationship.sourceSlug);
    const targetProjectId = projectIdBySlug.get(relationship.targetSlug);
    if (!sourceProjectId || !targetProjectId) return;
    const pairKey = sourceProjectId + '>' + targetProjectId + ':' + relationship.kind;
    if (seen.has(pairKey)) return;
    seen.add(pairKey);
    rows.push({
      id: 'rln_' + String(index + 1).padStart(3, '0'),
      sourceProjectId,
      targetProjectId,
      kind: relationship.kind,
      label: relationship.label,
      isPublic: true,
      sortOrder: relationship.sortOrder,
      createdAt: now - 200 * 86_400_000,
    });
  });
  return rows;
}

/**
 * Resolves outbound edges plus the derived inbound edges for a slug ([REL-3]).
 * The edge set defaults to the seed; callers (and tests) may pass an explicit
 * set instead — the seed carries no edges by design (AD-80), so the inverse
 * derivation is exercised with explicit edges rather than invented seed rows.
 */
export function resolveBidirectionalEdges(
  slug: string,
  edges: readonly SeedRelationship[] = SEED_RELATIONSHIPS,
): {
  outbound: readonly SeedRelationship[];
  inbound: readonly { sourceSlug: string; targetSlug: string; kind: RelationshipKind; label: string }[];
} {
  const outbound = edges.filter((relationship) => relationship.sourceSlug === slug);
  const inbound = edges.filter((relationship) => relationship.targetSlug === slug).map((relationship) => ({
    sourceSlug: relationship.targetSlug,
    targetSlug: relationship.sourceSlug,
    kind: INVERSE_RELATION_KINDS[relationship.kind],
    label: relationship.label,
  }));
  return { outbound, inbound };
}

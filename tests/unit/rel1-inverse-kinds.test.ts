/**
 * [REL-1]/[REL-3] correction: the inverse-kind table must be total and
 * involutive - inverting twice returns the original kind, and only the two
 * symmetric kinds may map to themselves. This test locks the fix in
 * (previously `succeeded_by` mapped to itself and `spin_off_of` mapped to
 * `succeeded_by`, which is not a valid pairing).
 */
import { describe, expect, it } from 'vitest';
import { RELATIONSHIP_KINDS } from '@/lib/db/schema';
import {
  INVERSE_RELATION_KINDS,
  SYMMETRIC_RELATION_KINDS,
  inverseKind,
  resolveBidirectionalEdges,
  SEED_RELATIONSHIPS,
} from '@/lib/seed/relationships';

describe('REL-1: canonical edge kinds', () => {
  it('is exactly the six kinds the brief names', () => {
    expect([...RELATIONSHIP_KINDS]).toEqual([
      'powers',
      'depends_on',
      'companion_to',
      'succeeded_by',
      'shared_core',
      'spin_off_of',
    ]);
  });

  it('maps every kind to a kind in the same set (total map)', () => {
    for (const kind of RELATIONSHIP_KINDS) {
      expect(RELATIONSHIP_KINDS).toContain(INVERSE_RELATION_KINDS[kind]);
    }
  });

  it('is involutive: inverse(inverse(k)) === k for all six kinds', () => {
    for (const kind of RELATIONSHIP_KINDS) {
      expect(inverseKind(inverseKind(kind))).toBe(kind);
    }
  });

  it('only companion_to and shared_core map to themselves', () => {
    const selfMapping = RELATIONSHIP_KINDS.filter((kind) => INVERSE_RELATION_KINDS[kind] === kind);
    expect([...selfMapping].sort()).toEqual([...SYMMETRIC_RELATION_KINDS].sort());
    expect([...selfMapping].sort()).toEqual(['companion_to', 'shared_core']);
  });

  it('pairs powers with depends_on and succeeded_by with spin_off_of', () => {
    expect(INVERSE_RELATION_KINDS.powers).toBe('depends_on');
    expect(INVERSE_RELATION_KINDS.depends_on).toBe('powers');
    expect(INVERSE_RELATION_KINDS.succeeded_by).toBe('spin_off_of');
    expect(INVERSE_RELATION_KINDS.spin_off_of).toBe('succeeded_by');
  });

  it('derives inbound edges with the inverse kind', () => {
    // AD-80: the seed carries no edges, so the derivation is exercised with an
    // explicit edge set instead of invented seed rows.
    const edges = resolveBidirectionalEdges('edge-apis', [
      { sourceSlug: 'apify-actors', targetSlug: 'edge-apis', kind: 'depends_on', label: 'Feeds compliance checks', sortOrder: 0 },
    ]);
    expect(edges.inbound.length).toBeGreaterThan(0);
    for (const edge of edges.inbound) {
      expect(RELATIONSHIP_KINDS).toContain(edge.kind);
    }
    // "apify-actors depends_on edge-apis" is reported to edge-apis as an
    // inbound edge of kind `powers` (source stays the page's own project).
    const fromApify = edges.inbound.find((edge) => edge.targetSlug === 'apify-actors');
    expect(fromApify?.kind).toBe('powers');
    expect(fromApify?.sourceSlug).toBe('edge-apis');
  });

  it('never authors a self-link in the seed data', () => {
    for (const relationship of SEED_RELATIONSHIPS) {
      expect(relationship.sourceSlug).not.toBe(relationship.targetSlug);
      expect(RELATIONSHIP_KINDS).toContain(relationship.kind);
    }
  });

  it('covers all six kinds across the edge set', () => {
    // AD-80: the seed carries no edges (no invented relationships), so kind
    // coverage is proven through the resolver with one explicit edge per kind.
    expect(SEED_RELATIONSHIPS).toHaveLength(0);
    const kinds = new Set(
      (['powers', 'depends_on', 'companion_to', 'succeeded_by', 'shared_core', 'spin_off_of'] as const).map(
        (kind, index) =>
          resolveBidirectionalEdges('edge-apis', [
            { sourceSlug: 'edge-apis', targetSlug: 'apify-actors', kind, label: 'kind ' + index, sortOrder: index },
          ]).outbound[0]?.kind,
      ),
    );
    expect([...kinds].sort()).toEqual([...RELATIONSHIP_KINDS].sort());
  });
});

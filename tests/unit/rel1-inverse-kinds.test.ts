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
    const edges = resolveBidirectionalEdges('chronicle-db');
    expect(edges.inbound.length).toBeGreaterThan(0);
    for (const edge of edges.inbound) {
      expect(RELATIONSHIP_KINDS).toContain(edge.kind);
    }
    // "specter-eval depends_on chronicle-db" is reported to chronicle-db as an
    // inbound edge of kind `powers` (source stays the page's own project).
    const fromSpecter = edges.inbound.find((edge) => edge.targetSlug === 'specter-eval');
    expect(fromSpecter?.kind).toBe('powers');
    expect(fromSpecter?.sourceSlug).toBe('chronicle-db');
  });

  it('never authors a self-link in the seed data', () => {
    for (const relationship of SEED_RELATIONSHIPS) {
      expect(relationship.sourceSlug).not.toBe(relationship.targetSlug);
      expect(RELATIONSHIP_KINDS).toContain(relationship.kind);
    }
  });

  it('covers all six kinds across the seed set', () => {
    const kinds = new Set(SEED_RELATIONSHIPS.map((relationship) => relationship.kind));
    expect([...kinds].sort()).toEqual([...RELATIONSHIP_KINDS].sort());
  });
});

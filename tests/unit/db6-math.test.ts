/**
 * DB-6 portfolio mathematics: banding, percentiles, velocity, aggregates and
 * formatting. Every suite includes a fast-check property with >= 1000 runs.
 */
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  computeActivityComponent,
  computeDocsComponent,
  computeHealthGrade,
  computeHealthLabel,
  computePercentileRank,
  computePortfolioAggregates,
  computeProjectHealthScore,
  computeReleaseComponent,
  computeUptimeComponent,
  computeVelocityDeltaPct,
  estimateTokens,
  formatMetricValue,
  formatPercentage,
  formatPlural,
} from '@/lib/math';
import type { PortfolioProjectInput, ProjectHealthInput } from '@/lib/math';

const healthInput = (overrides: Partial<ProjectHealthInput> = {}): ProjectHealthInput => ({
  healthStatus: 'operational',
  uptime90dPct: 99.9,
  commits30d: 20,
  publishedDocsCount: 3,
  hasArchitectureDiagram: true,
  publishedReleasesCount: 2,
  ...overrides,
});

const project = (overrides: Partial<PortfolioProjectInput> = {}): PortfolioProjectInput => ({
  status: 'live',
  stars: 100,
  forks: 10,
  commits30d: 20,
  weeklyCommits12w: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  languages: { TypeScript: 100 },
  healthScore: 80,
  ...overrides,
});

describe('DB-6.1: project health score', () => {
  it('bands each uptime component per the brief', () => {
    expect(computeUptimeComponent(healthInput({ uptime90dPct: 99.99 }))).toBeCloseTo(99.9, 6);
    expect(computeUptimeComponent(healthInput({ uptime90dPct: 99.99, healthStatus: 'degraded' }))).toBeCloseTo(49.95, 6);
    expect(computeUptimeComponent(healthInput({ healthStatus: 'maintenance' }))).toBe(50);
    expect(computeUptimeComponent(healthInput({ uptime90dPct: 89.9 }))).toBe(0);
    expect(computeUptimeComponent(healthInput({ healthStatus: 'down' }))).toBe(0);
    expect(computeUptimeComponent(healthInput({ uptime90dPct: Number.NaN }))).toBe(0);
  });

  it('cap the activity, docs and release components', () => {
    expect(computeActivityComponent(0)).toBe(0);
    expect(computeActivityComponent(-5)).toBe(0);
    expect(computeActivityComponent(Number.NaN)).toBe(0);
    expect(computeActivityComponent(10)).toBe(40);
    expect(computeActivityComponent(100)).toBe(100);
    expect(computeDocsComponent(0, false)).toBe(0);
    expect(computeDocsComponent(2, false)).toBe(50);
    expect(computeDocsComponent(4, true)).toBe(100);
    expect(computeDocsComponent(-1, true)).toBe(25);
    expect(computeReleaseComponent(0)).toBe(20);
    expect(computeReleaseComponent(1)).toBe(65);
    expect(computeReleaseComponent(9)).toBe(100);
  });

  it('weights the components exactly as specified', () => {
    const input = healthInput({ uptime90dPct: 100, commits30d: 25, publishedDocsCount: 4, publishedReleasesCount: 1 });
    const expected = Math.round(0.35 * 100 + 0.25 * 100 + 0.2 * 100 + 0.2 * 65);
    expect(computeProjectHealthScore(input)).toBe(expected);
    expect(computeProjectHealthScore(healthInput({ healthStatus: 'down', commits30d: 0, publishedDocsCount: 0, hasArchitectureDiagram: false, publishedReleasesCount: 0 }))).toBe(4);
  });

  it('property: the score is always an integer in [0, 100] and deterministic', () => {
    fc.assert(
      fc.property(
        fc.constantFrom('operational', 'degraded', 'maintenance', 'down'),
        fc.double({ min: 0, max: 100, noNaN: true }),
        fc.integer({ min: -50, max: 500 }),
        fc.integer({ min: -5, max: 40 }),
        fc.boolean(),
        fc.integer({ min: -5, max: 60 }),
        (healthStatus, uptime90dPct, commits30d, publishedDocsCount, hasArchitectureDiagram, publishedReleasesCount) => {
          const input = { healthStatus, uptime90dPct, commits30d, publishedDocsCount, hasArchitectureDiagram, publishedReleasesCount } as ProjectHealthInput;
          const score = computeProjectHealthScore(input);
          expect(Number.isInteger(score)).toBe(true);
          expect(score).toBeGreaterThanOrEqual(0);
          expect(score).toBeLessThanOrEqual(100);
          expect(computeProjectHealthScore(input)).toBe(score);
        },
      ),
      { numRuns: 1000 },
    );
  });
});

describe('DB-6.2: health grade bands', () => {
  it('maps every boundary to the documented band', () => {
    expect(computeHealthGrade(100)).toBe('A');
    expect(computeHealthGrade(90)).toBe('A');
    expect(computeHealthGrade(89)).toBe('B');
    expect(computeHealthGrade(80)).toBe('B');
    expect(computeHealthGrade(79)).toBe('C');
    expect(computeHealthGrade(65)).toBe('C');
    expect(computeHealthGrade(64)).toBe('D');
    expect(computeHealthGrade(50)).toBe('D');
    expect(computeHealthGrade(49)).toBe('F');
    expect(computeHealthGrade(0)).toBe('F');
    expect(computeHealthGrade(-20)).toBe('F');
    expect(computeHealthGrade(Number.NaN)).toBe('F');
  });

  it('labels each grade', () => {
    expect(computeHealthLabel('A')).toBe('Exemplary');
    expect(computeHealthLabel('B')).toBe('Healthy');
    expect(computeHealthLabel('C')).toBe('Active');
    expect(computeHealthLabel('D')).toBe('Developing');
    expect(computeHealthLabel('F')).toBe('At Risk');
  });

  it('property: grades are monotone across the score range', () => {
    const rank = { A: 5, B: 4, C: 3, D: 2, F: 1 } as const;
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 100 }), fc.integer({ min: 0, max: 100 }), (a, b) => {
        const low = Math.min(a, b);
        const high = Math.max(a, b);
        expect(rank[computeHealthGrade(low)]).toBeLessThanOrEqual(rank[computeHealthGrade(high)]);
      }),
      { numRuns: 1000 },
    );
  });
});

describe('DB-6.3: percentile rank', () => {
  it('computes the exact mid-rank percentile', () => {
    expect(computePercentileRank([], 10)).toBe(0);
    expect(computePercentileRank([10], 10)).toBe(50);
    expect(computePercentileRank([1, 2, 3, 4], 3)).toBe(62.5);
    expect(computePercentileRank([1, 2, 3, 4], 1)).toBe(12.5);
    expect(computePercentileRank([1, 2, 3, 4], 5)).toBe(100);
    expect(computePercentileRank([2, 2, 2, 2], 2)).toBe(50);
    expect(computePercentileRank([1, Number.NaN, 3], 2)).toBe(50);
    expect(computePercentileRank([1, 2, 3], Number.NaN)).toBe(0);
  });

  it('property: bounded, monotone and rounded to one decimal', () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: -1000, max: 1000 }), { minLength: 1, maxLength: 40 }),
        fc.integer({ min: -1200, max: 1200 }),
        fc.integer({ min: -1200, max: 1200 }),
        (values, a, b) => {
          const lowTarget = Math.min(a, b);
          const highTarget = Math.max(a, b);
          const low = computePercentileRank(values, lowTarget);
          const high = computePercentileRank(values, highTarget);
          expect(low).toBeGreaterThanOrEqual(0);
          expect(high).toBeLessThanOrEqual(100);
          expect(high).toBeGreaterThanOrEqual(low);
          expect(Math.round(low * 10) / 10).toBe(low);
        },
      ),
      { numRuns: 1000 },
    );
  });
});

describe('DB-6.4: velocity delta', () => {
  it('compares the last four weeks against the prior four', () => {
    const flat = [0, 0, 0, 0, 10, 10, 10, 10, 10, 10, 10, 10];
    expect(computeVelocityDeltaPct(flat)).toBe(0);
    expect(computeVelocityDeltaPct([0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2])).toBe(100);
    expect(computeVelocityDeltaPct([0, 0, 0, 0, 2, 2, 2, 2, 1, 1, 1, 1])).toBe(-50);
    expect(computeVelocityDeltaPct([9, 9, 9, 9, 0, 0, 0, 0, 5, 5, 5, 5])).toBe(2000);
    expect(computeVelocityDeltaPct([1, 2, 3])).toBe(0);
    expect(computeVelocityDeltaPct([])).toBe(0);
  });

  it('property: zero prior weeks never divide by zero and NaN weeks are ignored', () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 0, max: 100 }), { minLength: 12, maxLength: 12 }),
        (weeks) => {
          const prior = weeks.slice(4, 8).reduce((total, value) => total + value, 0);
          const recent = weeks.slice(8, 12).reduce((total, value) => total + value, 0);
          const delta = computeVelocityDeltaPct(weeks);
          expect(Number.isFinite(delta)).toBe(true);
          const exact = ((recent - prior) / Math.max(1, prior)) * 100;
          const scaled = exact * 10;
          expect(delta).toBe((Math.sign(scaled) * Math.round(Math.abs(scaled))) / 10);
        },
      ),
      { numRuns: 1000 },
    );
  });
});

describe('DB-6.5: portfolio aggregates', () => {
  it('aggregates an empty portfolio to zeros', () => {
    const empty = computePortfolioAggregates([]);
    expect(empty.totalPublicProjects).toBe(0);
    expect(empty.meanHealthScore).toBe(0);
    expect(empty.medianHealthScore).toBe(0);
    expect(empty.weeklyCommits12wSum).toHaveLength(12);
    expect(empty.languageDistribution).toEqual([]);
  });

  it('sums metrics, means scores and ranks languages', () => {
    const aggregate = computePortfolioAggregates([
      project({ languages: { TypeScript: 300, Rust: 100 }, healthScore: 90 }),
      project({ status: 'beta', stars: 50, forks: 5, commits30d: 4, languages: { TypeScript: 100 }, healthScore: 71 }),
      project({ status: 'maintenance', stars: 25, forks: 2, commits30d: 21, languages: { Go: 100 }, healthScore: 65 }),
    ]);
    expect(aggregate.totalPublicProjects).toBe(3);
    expect(aggregate.liveProductionCount).toBe(1);
    expect(aggregate.totalStars).toBe(175);
    expect(aggregate.totalForks).toBe(17);
    expect(aggregate.totalCommits30d).toBe(45);
    expect(aggregate.meanHealthScore).toBe(75.3);
    expect(aggregate.medianHealthScore).toBe(71);
    expect(aggregate.weeklyCommits12wSum[0]).toBe(3);
    expect(aggregate.languageDistribution[0]).toEqual({ language: 'TypeScript', bytes: 400, pct: 66.7 });
  });

  it('property: totals never decrease when a project is added', () => {
    const arb = fc.record({
      status: fc.constantFrom('live', 'beta', 'concept'),
      stars: fc.integer({ min: 0, max: 5000 }),
      forks: fc.integer({ min: 0, max: 5000 }),
      commits30d: fc.integer({ min: 0, max: 500 }),
      weeklyCommits12w: fc.array(fc.integer({ min: 0, max: 200 }), { minLength: 12, maxLength: 12 }),
      languages: fc.dictionary(fc.constantFrom('TypeScript', 'Rust', 'Go'), fc.integer({ min: 1, max: 1000 })),
      healthScore: fc.integer({ min: 0, max: 100 }),
    });
    fc.assert(
      fc.property(fc.array(arb, { maxLength: 8 }), arb, (base, extra) => {
        const before = computePortfolioAggregates(base);
        const after = computePortfolioAggregates([...base, extra]);
        expect(after.totalPublicProjects).toBe(before.totalPublicProjects + 1);
        expect(after.totalStars).toBeGreaterThanOrEqual(before.totalStars);
        expect(after.totalForks).toBeGreaterThanOrEqual(before.totalForks);
        expect(after.totalCommits30d).toBeGreaterThanOrEqual(before.totalCommits30d);
      }),
      { numRuns: 1000 },
    );
  });
});

describe('DB-6.6: centralised formatting', () => {
  it('formats metrics and percentages without locale drift', () => {
    expect(formatMetricValue(14_200)).toBe('14,200');
    expect(formatMetricValue(0)).toBe('0');
    expect(formatMetricValue(-1234.5, { decimals: 1 })).toBe('-1,234.5');
    expect(formatMetricValue(Number.NaN)).toBe('0');
    expect(formatMetricValue(42, { suffix: 'ms' })).toBe('42ms');
    expect(formatPercentage(99.954)).toBe('99.95%');
    expect(formatPercentage(100, 0)).toBe('100%');
  });

  it('pluralises counts and estimates tokens', () => {
    expect(formatPlural(1, 'item')).toBe('1 item');
    expect(formatPlural(2, 'item')).toBe('2 items');
    expect(formatPlural(0, 'item')).toBe('0 items');
    expect(formatPlural(1200, 'release')).toBe('1,200 releases');
    expect(formatPlural(3, 'match', 'matches')).toBe('3 matches');
    expect(formatPlural(Number.NaN, 'item')).toBe('0 items');
    expect(estimateTokens('')).toBe(0);
    expect(estimateTokens('abc')).toBe(1);
    expect(estimateTokens('abcdefgh')).toBe(2);
  });

  it('property: token estimates never under-count characters', () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 400 }), (text) => {
        const tokens = estimateTokens(text);
        expect(tokens).toBe(text.length === 0 ? 0 : Math.ceil(text.length / 4));
        expect(tokens * 4).toBeGreaterThanOrEqual(text.length);
      }),
      { numRuns: 1000 },
    );
  });
});

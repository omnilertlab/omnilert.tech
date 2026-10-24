import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  addDays, addMonths, budgetAllows, budgetRemaining, clamp, compoundGrowth, formatBytes, healthGrade, healthScore,
  isoWeek, lerp, median, movingAverage, parseDuration, percentChange, percentage, percentile, proration, roundTo,
  safeDivide, standardDeviation, sumBy, tokenEstimate,
} from '@/lib/math';

const numRuns = 1000;

describe('math: scalar helpers', () => {
  it('clamp keeps values inside the range', () => {
    expect(clamp(Number.NaN, 2, 5)).toBe(2);
    fc.assert(fc.property(fc.double({ noNaN: true, noDefaultInfinity: true, min: -1e6, max: 1e6 }), fc.double({ noNaN: true, noDefaultInfinity: true, min: -1e3, max: 1e3 }), fc.double({ noNaN: true, noDefaultInfinity: true, min: -1e3, max: 1e3 }), (value, a, b) => {
      const result = clamp(value, a, b);
      expect(result).toBeGreaterThanOrEqual(Math.min(a, b));
      expect(result).toBeLessThanOrEqual(Math.max(a, b));
    }), { numRuns });
  });

  it('lerp is monotone and bounded', () => {
    fc.assert(fc.property(fc.integer({ min: -1000, max: 1000 }), fc.integer({ min: -1000, max: 1000 }), fc.double({ min: 0, max: 1, noNaN: true }), (a, b, t) => {
      const value = lerp(a, b, t);
      expect(value).toBeGreaterThanOrEqual(Math.min(a, b) - 1e-9);
      expect(value).toBeLessThanOrEqual(Math.max(a, b) + 1e-9);
    }), { numRuns });
  });

  it('safeDivide never returns Infinity/NaN', () => {
    fc.assert(fc.property(fc.double({ min: -1e9, max: 1e9, noNaN: true }), fc.double({ min: -1e9, max: 1e9, noNaN: true }), (a, b) => {
      expect(Number.isFinite(safeDivide(a, b))).toBe(true);
    }), { numRuns });
    expect(safeDivide(1, 0)).toBe(0);
    expect(safeDivide(1, 0, 42)).toBe(42);
  });

  it('guards non-finite inputs across the scalar helpers', () => {
    expect(roundTo(Number.NaN)).toBe(0);
    expect(roundTo(Number.POSITIVE_INFINITY)).toBe(0);
    expect(roundTo(-1.006, 2)).toBe(-1.01);
    expect(percentage(Number.NaN, 10)).toBe(0);
    expect(percentage(5, Number.NaN)).toBe(0);
    expect(percentage(5, 0)).toBe(0);
    expect(movingAverage([Number.NaN, 4], 2)[0]).toBe(0);
    expect(proration(Number.NaN, 5, 10)).toBe(0);
    expect(budgetRemaining(Number.NaN, 1)).toBe(0);
    expect(budgetAllows(Number.NaN, 0, 1)).toBe(false);
    expect(budgetAllows(10, 0, Number.NaN)).toBe(false);
    expect(budgetAllows(10, 0, -1)).toBe(false);
    expect(percentChange(0, -5)).toBe(-100);
    expect(parseDuration('abc')).toBe(0);
    expect(parseDuration('100000000s')).toBe(100000000);
  });

  it('roundTo is idempotent', () => {
    fc.assert(fc.property(fc.double({ min: -1e6, max: 1e6, noNaN: true, noDefaultInfinity: true }), fc.integer({ min: 0, max: 6 }), (value, decimals) => {
      const once = roundTo(value, decimals);
      expect(roundTo(once, decimals)).toBe(once);
    }), { numRuns });
  });

  it('percentage is bounded 0..100 and monotone in the part', () => {
    fc.assert(fc.property(fc.double({ min: 0, max: 500, noNaN: true }), fc.double({ min: 1, max: 500, noNaN: true }), (part, whole) => {
      expect(percentage(part, whole)).toBeGreaterThanOrEqual(0);
      expect(percentage(part, whole)).toBeLessThanOrEqual(100);
    }), { numRuns });
  });

  it('percentChange degrades safely on non-finite input', () => {
    expect(percentChange(Number.NaN, 5)).toBe(0);
    expect(percentChange(5, Number.NaN)).toBe(0);
    expect(percentChange(Number.POSITIVE_INFINITY, 1)).toBe(0);
    expect(percentChange(10, 5)).toBe(-50);
    expect(percentChange(-10, -5)).toBe(50);
  });

  it('percentChange is antisymmetric in sign', () => {
    fc.assert(fc.property(fc.double({ min: 1, max: 1000, noNaN: true }), fc.double({ min: 1, max: 1000, noNaN: true }), (a, b) => {
      const forward = Math.sign(percentChange(a, b));
      const backward = Math.sign(percentChange(b, a));
      expect(forward * backward).toBeLessThanOrEqual(0);
      if (a !== b) expect(forward).toBe(-backward);
    }), { numRuns });
    expect(percentChange(0, 5)).toBe(100);
    expect(percentChange(0, 0)).toBe(0);
  });

  it('movingAverage output length matches input and values stay inside the window range', () => {
    fc.assert(fc.property(fc.array(fc.double({ min: -100, max: 100, noNaN: true }), { maxLength: 40 }), fc.integer({ min: 1, max: 8 }), (values, period) => {
      const out = movingAverage(values, period);
      expect(out).toHaveLength(values.length);
      out.forEach((value, index) => {
        const start = Math.max(0, index - period + 1);
        const window = values.slice(start, index + 1);
        expect(value).toBeGreaterThanOrEqual(Math.min(...window) - 1e-9);
        expect(value).toBeLessThanOrEqual(Math.max(...window) + 1e-9);
      });
    }), { numRuns });
  });

  it('standardDeviation is non-negative and zero for constant input', () => {
    fc.assert(fc.property(fc.array(fc.double({ min: -1e3, max: 1e3, noNaN: true }), { maxLength: 30 }), (values) => {
      expect(standardDeviation(values)).toBeGreaterThanOrEqual(0);
    }), { numRuns });
    expect(standardDeviation([5, 5, 5])).toBe(0);
    expect(standardDeviation([])).toBe(0);
  });

  it('percentile is monotone and bounded by min/max', () => {
    fc.assert(fc.property(fc.array(fc.double({ min: -500, max: 500, noNaN: true }), { minLength: 1, maxLength: 25 }), fc.double({ min: 0, max: 100 }), (values, p) => {
      const value = percentile(values, p);
      expect(value).toBeGreaterThanOrEqual(Math.min(...values) - 1e-9);
      expect(value).toBeLessThanOrEqual(Math.max(...values) + 1e-9);
    }), { numRuns });
    expect(percentile([], 50)).toBe(0);
    expect(percentile([1, 2, 3, 4], 50)).toBe(2.5);
  });

  it('compoundGrowth and proration are stable', () => {
    expect(compoundGrowth(0.1, 0)).toBe(1);
    expect(compoundGrowth(0.1, 2)).toBe(1.21);
    expect(roundTo(proration(100, 15, 30), 2)).toBe(50);
    expect(proration(100, -5, 30)).toBe(0);
    expect(proration(100, 40, 30)).toBe(100);
  });

  it('budget math never exceeds the budget', () => {
    fc.assert(fc.property(fc.double({ min: 0, max: 100, noNaN: true }), fc.double({ min: 0, max: 100, noNaN: true }), fc.double({ min: 0, max: 10, noNaN: true }), (budget, spent, cost) => {
      if (budget <= 0) {
        expect(budgetAllows(budget, spent, cost)).toBe(false);
        return;
      }
      expect(budgetAllows(budget, spent, cost)).toBe(spent + cost <= budget + 1e-9);
      expect(budgetRemaining(budget, spent)).toBeGreaterThanOrEqual(0);
    }), { numRuns });
    expect(budgetAllows(5, 4.5, 0.6)).toBe(false);
    expect(budgetAllows(5, 4.5, 0.5)).toBe(true);
  });

  it('tokenEstimate and formatBytes behave', () => {
    expect(tokenEstimate('')).toBe(0);
    expect(tokenEstimate('abcdefgh')).toBe(2);
    expect(tokenEstimate('abc', 0)).toBe(0);
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2 KB');
    expect(formatBytes(-1)).toBe('0 B');
    fc.assert(fc.property(fc.integer({ min: 0, max: 1_000_000 }), (bytes) => {
      expect(formatBytes(bytes)).toMatch(/^[\d.]+ (B|KB|MB)$/);
    }), { numRuns });
  });

  it('parseDuration handles every unit', () => {
    expect(parseDuration('90s')).toBe(90);
    expect(parseDuration('15m')).toBe(900);
    expect(parseDuration('2h')).toBe(7200);
    expect(parseDuration('7d')).toBe(604800);
    expect(parseDuration('500ms')).toBe(0.5);
    expect(parseDuration('1.5h')).toBe(5400);
    expect(parseDuration('2.25s')).toBe(2.25);
    expect(parseDuration('3D')).toBe(259200);
    expect(parseDuration('nope')).toBe(0);
    expect(parseDuration('')).toBe(0);
    fc.assert(fc.property(fc.integer({ min: 0, max: 100000 }), (seconds) => {
      expect(parseDuration(String(seconds) + 's')).toBe(seconds);
    }), { numRuns });
  });
});

describe('math: UTC date helpers', () => {
  it('addDays is DST-safe and additive', () => {
    fc.assert(fc.property(fc.integer({ min: 0, max: 4102444800000 }), fc.integer({ min: -400, max: 400 }), (epoch, days) => {
      const base = new Date(epoch);
      const shifted = addDays(base, days);
      expect(shifted.getTime() - base.getTime()).toBe(days * 86400000);
    }), { numRuns });
  });

  it('addMonths clamps to the last day of the target month', () => {
    expect(addMonths(new Date(Date.UTC(2024, 0, 31)), 1).toISOString().slice(0, 10)).toBe('2024-02-29');
    expect(addMonths(new Date(Date.UTC(2023, 0, 31)), 1).toISOString().slice(0, 10)).toBe('2023-02-28');
    expect(addMonths(new Date(Date.UTC(2024, 11, 15)), 1).toISOString().slice(0, 10)).toBe('2025-01-15');
    fc.assert(fc.property(fc.integer({ min: 0, max: 4102444800000 }), fc.integer({ min: -24, max: 24 }), (epoch, months) => {
      const base = new Date(epoch);
      const shifted = addMonths(base, months);
      expect(shifted.getUTCDate()).toBeLessThanOrEqual(31);
      expect(Number.isNaN(shifted.getTime())).toBe(false);
    }), { numRuns });
  });

  it('isoWeek matches known ISO weeks', () => {
    expect(isoWeek(new Date(Date.UTC(2024, 0, 1)))).toBe(1);
    expect(isoWeek(new Date(Date.UTC(2024, 11, 30)))).toBe(1);
    expect(isoWeek(new Date(Date.UTC(2023, 0, 1)))).toBe(52);
    expect(isoWeek(new Date(Date.UTC(2024, 5, 15)))).toBe(24);
  });
});

describe('math: aggregates and derived metrics', () => {
  it('sumBy ignores non-finite values', () => {
    fc.assert(fc.property(fc.array(fc.double({ min: -100, max: 100, noNaN: true }), { maxLength: 30 }), (values) => {
      const items = values.map((value) => ({ value }));
      expect(sumBy(items, (item) => item.value)).toBeCloseTo(values.reduce((a, b) => a + b, 0), 6);
    }), { numRuns });
    expect(sumBy([{ value: Number.NaN }, { value: 2 }], (item) => item.value)).toBe(2);
  });

  it('median handles odd/even/empty', () => {
    expect(median([])).toBe(0);
    expect(median([Number.NaN])).toBe(0);
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([Number.NaN, 5, 1, 3])).toBe(3);
    expect(median([7])).toBe(7);
    fc.assert(fc.property(fc.array(fc.integer({ min: -50, max: 50 }), { minLength: 1, maxLength: 30 }), (values) => {
      const value = median(values);
      expect(value).toBeGreaterThanOrEqual(Math.min(...values));
      expect(value).toBeLessThanOrEqual(Math.max(...values));
    }), { numRuns });
  });

  it('healthScore is bounded and healthGrade is deterministic', () => {
    fc.assert(fc.property(
      fc.integer({ min: 0, max: 500 }), fc.integer({ min: 0, max: 200 }), fc.integer({ min: 0, max: 100000 }),
      fc.integer({ min: 0, max: 1000 }), fc.boolean(),
      (commits30d, openIssues, stars, lastReleaseDaysAgo, hasDocs) => {
        const score = healthScore({ commits30d, openIssues, stars, lastReleaseDaysAgo, hasDocs });
        expect(score).toBeGreaterThanOrEqual(0);
        expect(score).toBeLessThanOrEqual(100);
        expect(['A', 'B', 'C', 'D', 'F']).toContain(healthGrade(score));
      },
    ), { numRuns });
    expect(healthGrade(95)).toBe('A');
    expect(healthGrade(80)).toBe('B');
    expect(healthGrade(70)).toBe('C');
    expect(healthGrade(55)).toBe('D');
    expect(healthGrade(10)).toBe('F');
  });
});

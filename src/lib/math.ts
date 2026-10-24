/**
 * Pure, deterministic math helpers ([DB-6], [VER-9]).
 *
 * Every function here is total (never throws), side-effect free and free of
 * ambient state (Date/math random) so that property-based tests and the
 * independent audit re-derivation can rely on exact equality.
 */

/** Clamp `value` into the inclusive [min, max] range. */
export function clamp(value: number, min: number, max: number): number {
  if (Number.isNaN(value)) return min;
  const lo = Math.min(min, max);
  const hi = Math.max(min, max);
  return Math.min(hi, Math.max(lo, value));
}

/** Linear interpolation between a and b at t (t is clamped to [0, 1]). */
export function lerp(a: number, b: number, t: number): number {
  const safeT = clamp(t, 0, 1);
  return a + (b - a) * safeT;
}

/** Division that returns `fallback` instead of Infinity/NaN. */
export function safeDivide(numerator: number, denominator: number, fallback = 0): number {
  if (denominator === 0 || !Number.isFinite(denominator)) return fallback;
  const result = numerator / denominator;
  return Number.isFinite(result) ? result : fallback;
}

/** Round to `decimals` places (half away from zero, deterministic). */
export function roundTo(value: number, decimals = 0): number {
  if (!Number.isFinite(value)) return 0;
  const factor = 10 ** clamp(Math.trunc(decimals), 0, 12);
  const scaled = value * factor;
  const rounded = Math.sign(scaled) * Math.round(Math.abs(scaled));
  return rounded / factor;
}

/** `part` as a percentage of `whole`, clamped to [0, 100]. */
export function percentage(part: number, whole: number): number {
  if (!Number.isFinite(part) || !Number.isFinite(whole) || whole === 0) return 0;
  return clamp((part / whole) * 100, 0, 100);
}

/** Relative change from `previous` to `current`, as a percentage. */
export function percentChange(previous: number, current: number): number {
  if (!Number.isFinite(previous) || !Number.isFinite(current)) return 0;
  if (previous === 0) return current === 0 ? 0 : current > 0 ? 100 : -100;
  return ((current - previous) / Math.abs(previous)) * 100;
}

/** Simple moving average over `period` samples; partial windows use available samples. */
export function movingAverage(values: readonly number[], period: number): number[] {
  const size = Math.max(1, Math.trunc(period));
  const out: number[] = [];
  for (let i = 0; i < values.length; i += 1) {
    const start = Math.max(0, i - size + 1);
    const window = values.slice(start, i + 1).filter((v) => Number.isFinite(v));
    out.push(window.length === 0 ? 0 : safeDivide(window.reduce((a, b) => a + b, 0), window.length));
  }
  return out;
}

/** Population standard deviation (deterministic two-pass algorithm). */
export function standardDeviation(values: readonly number[]): number {
  const finite = values.filter((v) => Number.isFinite(v));
  if (finite.length === 0) return 0;
  const mean = safeDivide(finite.reduce((a, b) => a + b, 0), finite.length);
  const variance = safeDivide(finite.reduce((acc, v) => acc + (v - mean) ** 2, 0), finite.length);
  return Math.sqrt(variance);
}

/**
 * Linear-interpolation percentile (0..100) over unsorted values.
 * Returns 0 for an empty input.
 */
export function percentile(values: readonly number[], p: number): number {
  const finite = values.filter((v) => Number.isFinite(v)).slice().sort((a, b) => a - b);
  if (finite.length === 0) return 0;
  const rank = clamp(p, 0, 100) / 100;
  const index = (finite.length - 1) * rank;
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  // Bounds are guaranteed by the clamp above; Number() keeps the code branch-free.
  const low = Number(finite[lower]);
  const high = Number(finite[upper]);
  return low + (high - low) * (index - lower);
}

/** Compound growth factor: (1 + rate) ** periods. */
export function compoundGrowth(rate: number, periods: number): number {
  const safePeriods = Math.trunc(periods);
  if (safePeriods <= 0) return 1;
  return roundTo((1 + rate) ** safePeriods, 10);
}

/**
 * Prorated amount for a partial period, rounded to cents.
 * `daysUsed` is clamped to [0, totalDays].
 */
export function proration(amount: number, daysUsed: number, totalDays: number): number {
  if (!Number.isFinite(amount) || totalDays <= 0) return 0;
  const used = clamp(daysUsed, 0, totalDays);
  return roundTo(amount * (used / totalDays), 2);
}

/** Remaining AI budget in USD: max(0, budget - spent). */
export function budgetRemaining(budgetUsd: number, spentUsd: number): number {
  if (!Number.isFinite(budgetUsd) || !Number.isFinite(spentUsd)) return 0;
  return roundTo(Math.max(0, budgetUsd - spentUsd), 6);
}

/** True when a request of `costUsd` still fits under the daily budget. */
export function budgetAllows(budgetUsd: number, spentUsd: number, costUsd: number): boolean {
  if (!Number.isFinite(budgetUsd) || budgetUsd <= 0) return false;
  if (!Number.isFinite(costUsd) || costUsd < 0) return false;
  return spentUsd + costUsd <= budgetUsd + 1e-9;
}

/** Estimated token count for `text` (ceil of characters / 4 heuristic). */
export function tokenEstimate(text: string, charsPerToken = 4): number {
  if (charsPerToken <= 0) return 0;
  return Math.ceil(text.length / charsPerToken);
}

const BYTE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB'] as const;

/** Human readable byte size (binary units, 1 decimal above KB). */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < BYTE_UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const rounded = unit === 0 ? Math.round(value) : roundTo(value, 1);
  return rounded + ' ' + BYTE_UNITS[unit];
}

/** Parse a duration such as `90s`, `15m`, `2h`, `7d` into seconds. */
export function parseDuration(input: string): number {
  const match = /^\s*(\d+(?:\.\d+)?)\s*(ms|s|m|h|d)?\s*$/i.exec(input);
  if (!match) return 0;
  const raw = Number(match[1]);
  if (!Number.isFinite(raw)) return 0;
  const unit = (match[2] ?? 's').toLowerCase();
  const factor = unit === 'ms' ? 0.001 : unit === 's' ? 1 : unit === 'm' ? 60 : unit === 'h' ? 3600 : 86400;
  return roundTo(raw * factor, 3);
}

/** Add whole days in UTC (DST safe: calendar arithmetic, not milliseconds). */
export function addDays(date: Date, days: number): Date {
  const result = new Date(date.getTime());
  result.setUTCDate(result.getUTCDate() + Math.trunc(days));
  return result;
}

/** Add whole months in UTC, clamping to the last valid day of the target month. */
export function addMonths(date: Date, months: number): Date {
  const result = new Date(date.getTime());
  const day = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + Math.trunc(months));
  const daysInTarget = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();
  result.setUTCDate(Math.min(day, daysInTarget));
  return result;
}

/** ISO-8601 week number (1..53) for a UTC date. */
export function isoWeek(date: Date): number {
  const target = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNumber = (target.getUTCDay() + 6) % 7;
  target.setUTCDate(target.getUTCDate() - dayNumber + 3);
  const firstThursday = new Date(Date.UTC(target.getUTCFullYear(), 0, 4));
  const firstDayNumber = (firstThursday.getUTCDay() + 6) % 7;
  firstThursday.setUTCDate(firstThursday.getUTCDate() - firstDayNumber + 3);
  return 1 + Math.round((target.getTime() - firstThursday.getTime()) / (7 * 86_400_000));
}

/** Sum of a numeric projection; non-finite values count as 0. */
export function sumBy<T>(items: readonly T[], selector: (item: T) => number): number {
  return items.reduce((acc, item) => {
    const value = selector(item);
    return Number.isFinite(value) ? acc + value : acc;
  }, 0);
}

/** Median of the finite values (0 for an empty input). */
export function median(values: readonly number[]): number {
  const finite = values.filter((v) => Number.isFinite(v)).slice().sort((a, b) => a - b);
  if (finite.length === 0) return 0;
  const mid = Math.floor(finite.length / 2);
  // Bounds are guaranteed by the empty-input guard above.
  if (finite.length % 2 === 1) return Number(finite[mid]);
  const low = Number(finite[mid - 1]);
  const high = Number(finite[mid]);
  return (low + high) / 2;
}

/** Health score (0..100) from normalised 0..1 signals ([DB-6]). */
export function healthScore(signals: {
  readonly commits30d: number;
  readonly openIssues: number;
  readonly stars: number;
  readonly lastReleaseDaysAgo: number;
  readonly hasDocs: boolean;
}): number {
  const activity = clamp(signals.commits30d / 40, 0, 1) * 35;
  const issues = (1 - clamp(signals.openIssues / 60, 0, 1)) * 20;
  const reach = clamp(Math.log10(Math.max(1, signals.stars)) / 4, 0, 1) * 20;
  const recency = (1 - clamp(signals.lastReleaseDaysAgo / 180, 0, 1)) * 15;
  const docs = signals.hasDocs ? 10 : 0;
  return roundTo(clamp(activity + issues + reach + recency + docs, 0, 100), 2);
}

/** Letter grade (A..F) derived from a 0..100 health score. */
export function healthGrade(score: number): 'A' | 'B' | 'C' | 'D' | 'F' {
  const safe = clamp(score, 0, 100);
  if (safe >= 90) return 'A';
  if (safe >= 78) return 'B';
  if (safe >= 64) return 'C';
  if (safe >= 50) return 'D';
  return 'F';
}

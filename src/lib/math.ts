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


/**
 * ---------------------------------------------------------------------------
 * Portfolio mathematics ([DB-6])
 * ---------------------------------------------------------------------------
 * These are the canonical derived-metric functions from BRIEF.md 3.1 DB-6.
 * They are pure: no I/O, no clock, no environment access, so unit, property,
 * mutation and independent re-derivation tests can all target them directly.
 */

/** The signal bundle the health score is computed from ([DB-6.1]). */
export interface ProjectHealthInput {
  readonly healthStatus: 'operational' | 'degraded' | 'maintenance' | 'down';
  readonly uptime90dPct: number;
  readonly commits30d: number;
  readonly publishedDocsCount: number;
  readonly hasArchitectureDiagram: boolean;
  readonly publishedReleasesCount: number;
}

/** Uptime component U in [0, 100] ([DB-6.1]). */
export function computeUptimeComponent(input: ProjectHealthInput): number {
  const uptime = Number.isFinite(input.uptime90dPct) ? input.uptime90dPct : 0;
  const informative = uptime < 90 ? 0 : clamp((uptime - 90) * 10, 0, 100);
  switch (input.healthStatus) {
    case 'operational':
      return informative;
    case 'degraded':
      return informative / 2;
    case 'maintenance':
      return 50;
    default:
      return 0;
  }
}

/** Activity component A = min(100, commits30d * 4) ([DB-6.1]). */
export function computeActivityComponent(commits30d: number): number {
  if (!Number.isFinite(commits30d) || commits30d <= 0) return 0;
  return Math.min(100, commits30d * 4);
}

/** Documentation component D = min(100, docs*25 + (diagram ? 25 : 0)) ([DB-6.1]). */
export function computeDocsComponent(publishedDocsCount: number, hasArchitectureDiagram: boolean): number {
  const docs = Number.isFinite(publishedDocsCount) && publishedDocsCount > 0 ? Math.floor(publishedDocsCount) : 0;
  return Math.min(100, docs * 25 + (hasArchitectureDiagram ? 25 : 0));
}

/** Release component R = releases > 0 ? min(100, 50 + releases*15) : 20 ([DB-6.1]). */
export function computeReleaseComponent(publishedReleasesCount: number): number {
  if (!Number.isFinite(publishedReleasesCount) || publishedReleasesCount <= 0) return 20;
  return Math.min(100, 50 + Math.floor(publishedReleasesCount) * 15);
}

/**
 * Deterministic integer health score in [0, 100] ([DB-6.1]):
 * round(0.35*U + 0.25*A + 0.20*D + 0.20*R), clamped.
 */
export function computeProjectHealthScore(input: ProjectHealthInput): number {
  const uptime = computeUptimeComponent(input);
  const activity = computeActivityComponent(input.commits30d);
  const docs = computeDocsComponent(input.publishedDocsCount, input.hasArchitectureDiagram);
  const releases = computeReleaseComponent(input.publishedReleasesCount);
  const raw = 0.35 * uptime + 0.25 * activity + 0.2 * docs + 0.2 * releases;
  return Math.round(clamp(raw, 0, 100));
}

/** Health grade banding ([DB-6.2]). */
export type PortfolioHealthGrade = 'A' | 'B' | 'C' | 'D' | 'F';

/** Grade label shown next to the letter ([DB-6.2]). */
export type PortfolioHealthLabel = 'Exemplary' | 'Healthy' | 'Active' | 'Developing' | 'At Risk';

/** Maps a 0..100 score to the A-F band required by [DB-6.2]. */
export function computeHealthGrade(score: number): PortfolioHealthGrade {
  const safe = Number.isFinite(score) ? clamp(score, 0, 100) : 0;
  if (safe >= 90) return 'A';
  if (safe >= 80) return 'B';
  if (safe >= 65) return 'C';
  if (safe >= 50) return 'D';
  return 'F';
}

/** Human label for a grade band ([DB-6.2]). */
export function computeHealthLabel(grade: PortfolioHealthGrade): PortfolioHealthLabel {
  switch (grade) {
    case 'A':
      return 'Exemplary';
    case 'B':
      return 'Healthy';
    case 'C':
      return 'Active';
    case 'D':
      return 'Developing';
    default:
      return 'At Risk';
  }
}

/**
 * Mid-rank percentile in [0, 100] rounded to one decimal ([DB-6.3]):
 * P(x) = round1((count(<x) + 0.5*count(==x)) / N * 100).
 * Returns 0 for an empty sample or a non-finite target.
 */
export function computePercentileRank(values: readonly number[], target: number): number {
  if (!Number.isFinite(target)) return 0;
  const sample = values.filter((value) => Number.isFinite(value));
  if (sample.length === 0) return 0;
  let below = 0;
  let equal = 0;
  for (const value of sample) {
    if (value < target) below += 1;
    else if (value === target) equal += 1;
  }
  return roundTo(((below + 0.5 * equal) / sample.length) * 100, 1);
}

/**
 * 12-week velocity delta ([DB-6.4]): compares the most recent four weeks
 * (indices 8..11) against the prior four (indices 4..7), normalised by the
 * prior sum with a floor of 1 to avoid division blow-ups.
 */
export function computeVelocityDeltaPct(weekly12: readonly number[]): number {
  if (weekly12.length < 12) return 0;
  const safe = weekly12.map((value) => (Number.isFinite(value) ? value : 0));
  const prior = safe.slice(4, 8).reduce((total, value) => total + value, 0);
  const recent = safe.slice(8, 12).reduce((total, value) => total + value, 0);
  return roundTo(((recent - prior) / Math.max(1, prior)) * 100, 1);
}

/** Aggregate telemetry across the public portfolio ([DB-6.5]). */
export interface PortfolioAggregate extends Record<string, unknown> {
  readonly totalPublicProjects: number;
  readonly liveProductionCount: number;
  readonly totalStars: number;
  readonly totalForks: number;
  readonly totalCommits30d: number;
  readonly weeklyCommits12wSum: readonly number[];
  readonly meanHealthScore: number;
  readonly medianHealthScore: number;
  readonly languageDistribution: readonly { language: string; bytes: number; pct: number }[];
}

/** Minimal project shape the aggregate needs (a subset of the DB row). */
export interface PortfolioProjectInput {
  readonly status: string;
  readonly stars: number;
  readonly forks: number;
  readonly commits30d: number;
  readonly weeklyCommits12w: readonly number[];
  readonly languages: Readonly<Record<string, number>>;
  readonly healthScore: number;
}

const EMPTY_WEEKS: readonly number[] = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];

/**
 * Computes studio-wide aggregates from already-filtered public projects.
 * Callers MUST pass only public, published, non-deleted rows ([AUD-DAT-2]).
 */
export function computePortfolioAggregates(portfolio: readonly PortfolioProjectInput[]): PortfolioAggregate {
  const count = portfolio.length;
  const weeklySum = EMPTY_WEEKS.map((_, index) =>
    portfolio.reduce((total, project) => total + (Number.isFinite(project.weeklyCommits12w[index] ?? 0) ? (project.weeklyCommits12w[index] ?? 0) : 0), 0),
  );
  const scores = portfolio.map((project) => (Number.isFinite(project.healthScore) ? project.healthScore : 0));
  const languageTotals = new Map<string, number>();
  for (const project of portfolio) {
    for (const [language, bytes] of Object.entries(project.languages)) {
      if (!Number.isFinite(bytes) || bytes <= 0) continue;
      languageTotals.set(language, (languageTotals.get(language) ?? 0) + bytes);
    }
  }
  const totalBytes = [...languageTotals.values()].reduce((total, bytes) => total + bytes, 0);
  const languageDistribution = [...languageTotals.entries()]
    .map(([language, bytes]) => ({ language, bytes, pct: totalBytes === 0 ? 0 : roundTo((bytes / totalBytes) * 100, 1) }))
    .sort((a, b) => (b.bytes === a.bytes ? a.language.localeCompare(b.language) : b.bytes - a.bytes));
  return {
    totalPublicProjects: count,
    liveProductionCount: portfolio.filter((project) => project.status === 'live').length,
    totalStars: portfolio.reduce((total, project) => total + (Number.isFinite(project.stars) ? project.stars : 0), 0),
    totalForks: portfolio.reduce((total, project) => total + (Number.isFinite(project.forks) ? project.forks : 0), 0),
    totalCommits30d: portfolio.reduce((total, project) => total + (Number.isFinite(project.commits30d) ? project.commits30d : 0), 0),
    weeklyCommits12wSum: weeklySum,
    meanHealthScore: count === 0 ? 0 : roundTo(scores.reduce((total, score) => total + score, 0) / count, 1),
    medianHealthScore: roundTo(median(scores), 1),
    languageDistribution,
  };
}

/** Locale-independent metric formatting ([DB-6.6]): 14200 -> "14,200". */
export function formatMetricValue(value: number, options: { decimals?: number; suffix?: string } = {}): string {
  if (!Number.isFinite(value)) return '0';
  const decimals = options.decimals ?? 0;
  const fixed = Math.abs(value).toFixed(decimals);
  const [whole = '0', fraction] = fixed.split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const sign = value < 0 ? '-' : '';
  const body = fraction ? grouped + '.' + fraction : grouped;
  return sign + body + (options.suffix ?? '');
}

/** Percentage formatting ([DB-6.6]): 99.95 -> "99.95%". */
export function formatPercentage(value: number, decimals = 2): string {
  return formatMetricValue(value, { decimals, suffix: '%' });
}

/** Pluralisation ([DB-6.6]): "1 item" vs "2 items". */
export function formatPlural(count: number, singular: string, plural?: string): string {
  const safe = Number.isFinite(count) ? count : 0;
  const word = safe === 1 ? singular : (plural ?? singular + 's');
  return formatMetricValue(safe) + ' ' + word;
}

/** Token estimation ([DB-6.6]): ceil(chars / 4). */
export function estimateTokens(text: string): number {
  if (text.length === 0) return 0;
  return Math.max(1, Math.ceil(text.length / 4));
}

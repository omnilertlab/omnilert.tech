/**
 * Pure aggregation maths for the stack & metric explorer ([PUB-12], [AUD-DAT-11]).
 *
 * The page is a calculator, not a demo: every number it prints comes from here,
 * from the same content rows `/projects` lists. Keeping the maths in a pure
 * module means the sub-aggregates, health breakdowns and percentile rankings can
 * be asserted directly instead of being scraped out of rendered markup.
 */

export interface ExplorerLanguage {
  name: string;
  percentage: number;
}

/** One selectable project, reduced to what the explorer needs. */
export interface ExplorerProject {
  slug: string;
  name: string;
  tagline: string;
  status: string;
  divisionSlug: string;
  divisionName: string;
  /** Stack entries exactly as the content layer stores them (plain names). */
  stack: string[];
  languages: ExplorerLanguage[];
  tags: string[];
  stars: number;
  forks: number;
  openIssues: number;
  commits30d: number;
  uptime90dPct: number;
  docsCount: number;
  releasesCount: number;
  hasArchitecture: boolean;
  healthScore: number;
  healthGrade: 'A' | 'B' | 'C' | 'D' | 'F';
}

export interface ExplorerSelection {
  /** Language names the user ticked; empty means "any language". */
  languages: readonly string[];
  /** Division slugs the user ticked; empty means "any division". */
  divisions: readonly string[];
  /** Project statuses the user ticked; empty means "any status". */
  statuses: readonly string[];
  /** Substring over name, tagline and tags; empty means "no text filter". */
  query: string;
}

/** A facet value with the number of projects that carry it. */
export interface Facet {
  value: string;
  label: string;
  count: number;
}

export interface Aggregates {
  projectCount: number;
  totalStars: number;
  totalForks: number;
  totalOpenIssues: number;
  totalCommits30d: number;
  /** Arithmetic mean of the member health scores, one decimal. */
  meanHealth: number;
  /** Mean uptime across members, one decimal. */
  meanUptime: number;
  totalDocs: number;
  totalReleases: number;
  /** Non-negative integer. */
  medianStars: number;
  /** Mean commits per member, one decimal. */
  meanCommits: number;
  gradeHistogram: Record<'A' | 'B' | 'C' | 'D' | 'F', number>;
}

/** The four weighted components behind a health score ([DB-6.1]); each 0..100. */
export interface HealthBreakdown {
  uptime: number;
  activity: number;
  docs: number;
  releases: number;
  score: number;
}

export interface RankedProject {
  project: ExplorerProject;
  /** Mid-rank percentile of this project's health inside the member set. */
  healthPercentile: number;
  /** Mid-rank percentile of this project's stars inside the member set. */
  starsPercentile: number;
}

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));
const round1 = (value: number): number => Math.round(value * 10) / 10;

/** Uptime component U = clamp(uptime, 0, 100) ([DB-6.1]). */
export function uptimeComponent(uptime90dPct: number): number {
  return Number.isFinite(uptime90dPct) ? clamp(uptime90dPct, 0, 100) : 0;
}

/** Activity component A = min(100, commits30d * 4) ([DB-6.1]). */
export function activityComponent(commits30d: number): number {
  const commits = Number.isFinite(commits30d) && commits30d > 0 ? Math.floor(commits30d) : 0;
  return Math.min(100, commits * 4);
}

/** Docs component D = min(100, docs*25 + (hasArchitecture ? 25 : 0)) ([DB-6.1]). */
export function docsComponent(publishedDocsCount: number, hasArchitectureDiagram: boolean): number {
  const docs = Number.isFinite(publishedDocsCount) && publishedDocsCount > 0 ? Math.floor(publishedDocsCount) : 0;
  return Math.min(100, docs * 25 + (hasArchitectureDiagram ? 25 : 0));
}

/** Release component R = releases > 0 ? min(100, 50 + releases*15) : 20 ([DB-6.1]). */
export function releaseComponent(publishedReleasesCount: number): number {
  if (!Number.isFinite(publishedReleasesCount) || publishedReleasesCount <= 0) return 20;
  return Math.min(100, 50 + Math.floor(publishedReleasesCount) * 15);
}

/** The breakdown that `computeProjectHealthScore` rounds into one integer. */
export function healthBreakdown(project: ExplorerProject): HealthBreakdown {
  const uptime = uptimeComponent(project.uptime90dPct);
  const activity = activityComponent(project.commits30d);
  const docs = docsComponent(project.docsCount, project.hasArchitecture);
  const releases = releaseComponent(project.releasesCount);
  const raw = 0.35 * uptime + 0.25 * activity + 0.2 * docs + 0.2 * releases;
  return { uptime, activity, docs, releases, score: Math.round(clamp(raw, 0, 100)) };
}

/**
 * Mid-rank percentile in [0, 100] with one decimal ([DB-6.3]):
 * `P(x) = round1((count(<x) + 0.5*count(==x)) / N * 100)`.
 */
export function percentileRank(values: readonly number[], target: number): number {
  if (!Number.isFinite(target)) return 0;
  const sample = values.filter((value) => Number.isFinite(value));
  if (sample.length === 0) return 0;
  let below = 0;
  let equal = 0;
  for (const value of sample) {
    if (value < target) below += 1;
    else if (value === target) equal += 1;
  }
  return round1(((below + 0.5 * equal) / sample.length) * 100);
}

/** Mean rounded to one decimal; 0 for an empty sample. */
export function mean(values: readonly number[]): number {
  if (values.length === 0) return 0;
  return round1(values.reduce((sum, value) => sum + value, 0) / values.length);
}

/** Lower median for even samples; 0 for an empty sample. */
export function median(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[middle] ?? 0;
  const lower = sorted[middle - 1] ?? 0;
  const upper = sorted[middle] ?? 0;
  return Math.floor((lower + upper) / 2);
}

const GRADES = ['A', 'B', 'C', 'D', 'F'] as const;

/** Every language name across the portfolio, most-used first. */
export function languageFacets(projects: readonly ExplorerProject[]): Facet[] {
  const counts = new Map<string, number>();
  for (const project of projects) {
    for (const language of project.languages) counts.set(language.name, (counts.get(language.name) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([value, count]) => ({ value, label: value, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

/** Every division with at least one project, alphabetical. */
export function divisionFacets(projects: readonly ExplorerProject[]): Facet[] {
  const counts = new Map<string, { label: string; count: number }>();
  for (const project of projects) {
    if (project.divisionSlug.length === 0) continue;
    const entry = counts.get(project.divisionSlug);
    if (entry) entry.count += 1;
    else counts.set(project.divisionSlug, { label: project.divisionName, count: 1 });
  }
  return [...counts.entries()]
    .map(([value, entry]) => ({ value, label: entry.label, count: entry.count }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

/** Every status with at least one project, alphabetical. */
export function statusFacets(projects: readonly ExplorerProject[]): Facet[] {
  const counts = new Map<string, number>();
  for (const project of projects) counts.set(project.status, (counts.get(project.status) ?? 0) + 1);
  return [...counts.entries()]
    .map(([value, count]) => ({ value, label: value.replace(/_/g, ' '), count }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

/**
 * Filters the portfolio. Facets inside one dimension are ORed, dimensions are
 * ANDed, so "Rust or Go, in Infrastructure" means exactly that.
 */
export function filterProjects(projects: readonly ExplorerProject[], selection: ExplorerSelection): ExplorerProject[] {
  const languages = new Set(selection.languages);
  const divisions = new Set(selection.divisions);
  const statuses = new Set(selection.statuses);
  const query = selection.query.trim().toLowerCase();

  return projects.filter((project) => {
    if (languages.size > 0 && !project.languages.some((language) => languages.has(language.name))) return false;
    if (divisions.size > 0 && !divisions.has(project.divisionSlug)) return false;
    if (statuses.size > 0 && !statuses.has(project.status)) return false;
    if (query.length > 0) {
      const haystack = (project.name + ' ' + project.tagline + ' ' + project.tags.join(' ')).toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });
}

/** Live sub-aggregates over the filtered members ([AUD-DAT-11]). */
export function aggregate(projects: readonly ExplorerProject[]): Aggregates {
  const healthScores = projects.map((project) => project.healthScore);
  const gradeHistogram: Record<'A' | 'B' | 'C' | 'D' | 'F', number> = { A: 0, B: 0, C: 0, D: 0, F: 0 };
  for (const project of projects) gradeHistogram[project.healthGrade] += 1;

  return {
    projectCount: projects.length,
    totalStars: projects.reduce((sum, project) => sum + project.stars, 0),
    totalForks: projects.reduce((sum, project) => sum + project.forks, 0),
    totalOpenIssues: projects.reduce((sum, project) => sum + project.openIssues, 0),
    totalCommits30d: projects.reduce((sum, project) => sum + project.commits30d, 0),
    meanHealth: mean(healthScores),
    meanUptime: mean(projects.map((project) => project.uptime90dPct)),
    totalDocs: projects.reduce((sum, project) => sum + project.docsCount, 0),
    totalReleases: projects.reduce((sum, project) => sum + project.releasesCount, 0),
    medianStars: median(projects.map((project) => project.stars)),
    meanCommits: mean(projects.map((project) => project.commits30d)),
    gradeHistogram,
  };
}

/**
 * Ranks the members by health, with each project's percentile computed inside
 * the member set (not the whole portfolio) so the ranking always answers "where
 * does this project stand among the ones I selected".
 */
export function rankProjects(projects: readonly ExplorerProject[]): RankedProject[] {
  const health = projects.map((project) => project.healthScore);
  const stars = projects.map((project) => project.stars);
  return [...projects]
    .sort((a, b) => b.healthScore - a.healthScore || b.stars - a.stars || a.name.localeCompare(b.name))
    .map((project) => ({
      project,
      healthPercentile: percentileRank(health, project.healthScore),
      starsPercentile: percentileRank(stars, project.stars),
    }));
}

/** Share of a language inside the selected members, as whole percents. */
export function languageShare(projects: readonly ExplorerProject[]): Facet[] {
  const totals = new Map<string, number>();
  for (const project of projects) {
    for (const language of project.languages) totals.set(language.name, (totals.get(language.name) ?? 0) + language.percentage);
  }
  const sum = [...totals.values()].reduce((total, value) => total + value, 0);
  if (sum === 0) return [];
  return [...totals.entries()]
    .map(([value, total]) => ({ value, label: value, count: Math.round((total / sum) * 100) }))
    .filter((facet) => facet.count > 0)
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

export { GRADES };
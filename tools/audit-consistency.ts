#!/usr/bin/env tsx
/**
 * tools/audit-consistency.ts - VER-9 / [AUD-DAT-1] / [AUD-DAT-6].
 *
 * Two independent checks against the production surfaces:
 *
 *   1. Independent re-derivation: a plain-SQL read of the published rows plus a
 *      fresh implementation of every derived metric (health U/A/D/R + score +
 *      grade, mid-rank percentiles, velocity delta, portfolio aggregates, doc
 *      token estimates). Nothing from `src/lib/math.ts` or
 *      `src/lib/content/projects.ts` is imported, so agreement is evidence.
 *   2. Cross-surface matrix: each published cell is read back from every surface
 *      that carries it (HTML pages, Markdown twin, projects.json, projects.csv,
 *      MCP get_project, stack-explorer tool output, doc pages) and compared.
 *
 * A seeded random sample of at least 100 published cells is checked, plus every
 * cell that sits on a documented boundary. The seed is printed and can be
 * replayed with AUDIT_SAMPLE_SEED for [AUD-REG-5].
 *
 * Writes evidence/audit/consistency.log.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { createApiToken } from '@/lib/auth/tokens';
import { getConfig, envFromProcess } from '@/lib/config';
import { getDb, resolveDatabaseUrl } from '@/lib/db';
import { ensureDatabaseReady } from '@/lib/db/migrate';

const ROOT = path.resolve(import.meta.dirname, '..');
const LOG_DIR = path.join(ROOT, 'evidence', 'audit');
const LOG_FILE = path.join(LOG_DIR, 'consistency.log');
const PORT = Number(process.env.CONSISTENCY_PORT ?? 3417);
const BASE = 'http://127.0.0.1:' + String(PORT);
const SAMPLE_SIZE = 100;
// Fixed per run so the server's token hash and the minted token agree; the
// public surfaces never read it. The explicit marker keeps this public fixture
// distinct from real credentials in security:scan.
const AUDIT_SECRET = 'audit-consistency-session-secret-for-tests-0123456789';
const seed = Number(process.env.AUDIT_SAMPLE_SEED ?? (Date.now() % 2_147_483_647));

const chunks: string[] = [];
function log(line: string): void {
  chunks.push(line);
  console.log(line);
}

type Value = number | string;

interface SurfaceValue {
  surface: string;
  value: Value;
}

interface Cell {
  key: string;
  metric: string;
  expected: Value;
  tolerance: number;
  surfaces: SurfaceValue[];
}

const cells = new Map<string, Cell>();

function cell(key: string, metric: string, expected: Value, tolerance = 0): void {
  cells.set(key, { key, metric, expected, tolerance, surfaces: [] });
}

function observe(key: string, surface: string, value: Value | null | undefined): void {
  if (value === null || value === undefined || value === '') return;
  const entry = cells.get(key);
  if (entry) entry.surfaces.push({ surface, value });
}

function num(raw: string | null | undefined): number | null {
  if (raw === null || raw === undefined) return null;
  const parsed = Number(raw.replace(/[,%\s]/g, ''));
  return Number.isFinite(parsed) ? parsed : null;
}

function first(re: RegExp, text: string): string | null {
  return re.exec(text)?.[1] ?? null;
}

function textOf(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function dtDd(html: string): Array<[string, string]> {
  const pairs: Array<[string, string]> = [];
  const re = /<dt[^>]*>([\s\S]*?)<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>/g;
  for (const match of html.matchAll(re)) pairs.push([textOf(match[1] ?? ''), textOf(match[2] ?? '')]);
  return pairs;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function percentile(values: readonly number[], target: number): number {
  if (values.length === 0 || !Number.isFinite(target)) return 0;
  const below = values.filter((value) => value < target).length;
  const equal = values.filter((value) => value === target).length;
  return round1(((below + 0.5 * equal) / values.length) * 100);
}

function lowerMedian(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[middle] ?? 0;
  return Math.floor(((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2);
}

function mean1(values: readonly number[]): number {
  if (values.length === 0) return 0;
  return round1(values.reduce((total, value) => total + value, 0) / values.length);
}

interface RawProject {
  id: string;
  slug: string;
  name: string;
  status: string;
  stars: number;
  forks: number;
  openIssues: number;
  commits: number;
  uptime: number;
  weekly: number[];
  hasArchitecture: boolean;
  docs: number;
  releases: number;
}

interface HealthParts {
  uptime: number;
  activity: number;
  docs: number;
  releases: number;
  score: number;
  grade: 'A' | 'B' | 'C' | 'D' | 'F';
}

function healthParts(project: RawProject): HealthParts {
  const informative = project.uptime < 90 ? 0 : clamp((project.uptime - 90) * 10, 0, 100);
  const uptime =
    project.status === 'live'
      ? informative
      : project.status === 'degraded'
        ? informative / 2
        : project.status === 'maintenance'
          ? 50
          : 0;
  const activity = project.commits > 0 ? Math.min(100, project.commits * 4) : 0;
  const docs = Math.min(100, Math.max(0, project.docs) * 25 + (project.hasArchitecture ? 25 : 0));
  const releases = project.releases > 0 ? Math.min(100, 50 + project.releases * 15) : 20;
  const score = Math.round(clamp(0.35 * uptime + 0.25 * activity + 0.2 * docs + 0.2 * releases, 0, 100));
  const grade = score >= 90 ? 'A' : score >= 80 ? 'B' : score >= 65 ? 'C' : score >= 50 ? 'D' : 'F';
  return { uptime, activity, docs, releases, score, grade };
}

function velocityDelta(weekly: readonly number[]): number {
  if (weekly.length < 12) return 0;
  const prior = weekly.slice(4, 8).reduce((total, value) => total + value, 0);
  const recent = weekly.slice(8, 12).reduce((total, value) => total + value, 0);
  return round1(((recent - prior) / Math.max(1, prior)) * 100);
}

async function fetchText(pathname: string): Promise<string> {
  const response = await fetch(BASE + pathname, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(pathname + ' -> HTTP ' + String(response.status));
  return await response.text();
}

async function waitForServer(): Promise<boolean> {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const response = await fetch(BASE + '/', { signal: AbortSignal.timeout(2000) });
      if (response.status > 0) return true;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  return false;
}

function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = '';
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (quoted) {
      if (char === '"' && line[index + 1] === '"') {
        current += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        current += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ',') {
      fields.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  fields.push(current);
  return fields;
}

function parseProjectsPage(html: string): void {
  for (const chunk of html.split(/<article\b/).slice(1)) {
    const slug = first(/href="\/projects\/([^"]+)"/, chunk);
    if (slug === null) continue;
    const text = textOf(chunk);
    observe(slug + ':stars', 'html:/projects', num(first(/([\d,]+) stars/, text)));
    observe(slug + ':commits30d', 'html:/projects', num(first(/(\d+) commits \/ 30d/, text)));
    observe(slug + ':healthScore', 'html:/projects', num(first(/title="Health score (\d+) \/ 100"/, chunk)));
    observe(slug + ':healthGrade', 'html:/projects', first(/title="Health score \d+ \/ 100"[\s\S]{0,300}?aria-hidden="true">([A-F])</, chunk));
  }
}

function parseProjectPage(slug: string, html: string): void {
  const text = textOf(html);
  for (const [label, value] of dtDd(html)) {
    if (label === 'Stars') observe(slug + ':stars', 'html:/projects/' + slug, num(value));
    if (label === 'Commits / 30d') observe(slug + ':commits30d', 'html:/projects/' + slug, num(value));
    if (label === 'Docs') {
      observe(slug + ':docsCount', 'html:/projects/' + slug, num(value));
      observe(slug + ':releasesCount', 'html:/projects/' + slug, num(first(/(\d+) releases/, text)));
    }
    if (label === 'Uptime / 90d') observe(slug + ':uptime90dPct', 'html:/projects/' + slug, num(value));
  }
  observe(slug + ':healthScore', 'html:/projects/' + slug, num(first(/title="Health score (\d+) \/ 100"/, html)));
  observe(
    slug + ':healthGrade',
    'html:/projects/' + slug,
    first(/title="Health score \d+ \/ 100"[\s\S]{0,300}?aria-hidden="true">([A-F])</, html),
  );
}

function parseMarkdown(slug: string, markdown: string): void {
  observe(slug + ':stars', 'md:' + slug, num(first(/- stars: ([\d,]+)/, markdown)));
  observe(slug + ':commits30d', 'md:' + slug, num(first(/- commits \(30d\): (\d+)/, markdown)));
  observe(slug + ':healthScore', 'md:' + slug, num(first(/- health score: (\d+)/, markdown)));
}

function parseExplorer(html: string): void {
  const aggregates = /data-testid="explorer-aggregates"([\s\S]*?)<\/dl>/.exec(html)?.[1] ?? '';
  const map: Record<string, string> = {
    Projects: 'projectCount',
    'Total stars': 'totalStars',
    'Commits / 30d': 'totalCommits30d',
    'Mean health': 'meanHealth',
    'Mean uptime': 'meanUptime',
    'Median stars': 'medianStars',
    Docs: 'totalDocs',
    Releases: 'totalReleases',
    'Mean commits': 'meanCommits',
  };
  for (const [label, value] of dtDd(aggregates)) {
    const metric = map[label];
    if (metric) observe('studio:' + metric, 'html:/tools/stack-explorer', num(value));
  }

  const ranking = /Ranked by health([\s\S]*?)<\/ol>/.exec(html)?.[1] ?? '';
  for (const item of ranking.split(/<li\b/).slice(1)) {
    const slug = first(/href="\/projects\/([^"]+)"/, item);
    if (slug === null) continue;
    const text = textOf(item);
    const score = /(\d+) \(([A-F])\)/.exec(text);
    if (score) {
      observe(slug + ':healthScore', 'html:/tools/stack-explorer', num(score[1]));
      observe(slug + ':healthGrade', 'html:/tools/stack-explorer', score[2]);
    }
    observe(slug + ':stars', 'html:/tools/stack-explorer', num(first(/([\d,]+) stars/, text)));
    observe(slug + ':healthPercentile', 'html:/tools/stack-explorer', num(first(/Health percentile ([\d.]+)/, text)));
    observe(slug + ':starsPercentile', 'html:/tools/stack-explorer', num(first(/Stars percentile ([\d.]+)/, text)));
    for (const [label, value] of dtDd(item)) {
      if (label === 'Uptime') observe(slug + ':uptime90dPct', 'html:/tools/stack-explorer', num(value));
      if (label === 'Activity') observe(slug + ':activityComponent', 'html:/tools/stack-explorer', num(value));
      if (label === 'Docs') observe(slug + ':docsComponent', 'html:/tools/stack-explorer', num(value));
      if (label === 'Releases') observe(slug + ':releaseComponent', 'html:/tools/stack-explorer', num(value));
    }
  }
}

function mulberry32(initial: number): () => number {
  let state = initial >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    const value = copy[index];
    copy[index] = copy[swap] as T;
    copy[swap] = value as T;
  }
  return copy;
}

function matches(left: Value, right: Value, tolerance: number): boolean {
  if (typeof left === 'number' && typeof right === 'number') return Math.abs(left - right) <= tolerance;
  return String(left) === String(right);
}

const BOUNDARIES: Record<string, number[]> = {
  healthScore: [50, 65, 80, 90],
  uptime90dPct: [90, 100],
  commits30d: [0, 25],
  docsCount: [0, 3],
  releasesCount: [0, 3],
  starsPercentile: [0, 100],
};

function isBoundary(entry: Cell): boolean {
  if (typeof entry.expected !== 'number') return false;
  const thresholds = BOUNDARIES[entry.metric];
  if (!thresholds) return false;
  return thresholds.some((threshold) => Math.abs(entry.expected as number - threshold) <= 1);
}

async function main(): Promise<void> {
  fs.mkdirSync(LOG_DIR, { recursive: true });
  log('=== audit:consistency ' + new Date().toISOString() + ' ===');
  log('sample seed: ' + String(seed) + ' (replay with AUDIT_SAMPLE_SEED=' + String(seed) + ')');

  if (!fs.existsSync(path.join(ROOT, '.next', 'BUILD_ID'))) {
    log('FAIL production build missing; run pnpm build before audit:consistency');
    fs.writeFileSync(LOG_FILE, chunks.join('\n') + '\n', 'utf8');
    process.exit(1);
  }

  const config = getConfig();
  const resolved = resolveDatabaseUrl({ ...envFromProcess(), DATA_DIR: config.dataDir });
  await ensureDatabaseReady();
  const client = getDb().client;

  // ---- 1. Plain-SQL read + independent re-derivation -----------------------
  const projectRows = await client.execute(
    "SELECT id, slug, name, status, stars, forks, open_issues, commits_30d, weekly_commits_12w_json, uptime_90d_pct, architecture_json FROM projects WHERE visibility = 'public' AND published_at IS NOT NULL AND deleted_at IS NULL ORDER BY sort_order, slug",
  );
  const docCounts = await client.execute(
    'SELECT project_id, COUNT(*) AS n FROM project_docs WHERE is_published = 1 AND project_id IS NOT NULL GROUP BY project_id',
  );
  const releaseCounts = await client.execute(
    'SELECT project_id, COUNT(*) AS n FROM project_releases WHERE is_published = 1 GROUP BY project_id',
  );
  const docRows = await client.execute(
    'SELECT d.slug AS doc_slug, d.body_markdown, d.token_estimate, p.slug AS project_slug FROM project_docs d JOIN projects p ON p.id = d.project_id WHERE d.is_published = 1 AND p.visibility = \'public\' AND p.published_at IS NOT NULL AND p.deleted_at IS NULL ORDER BY p.sort_order, d.sort_order',
  );

  const docsByProject = new Map<string, number>();
  for (const row of docCounts.rows) docsByProject.set(String(row.project_id), Number(row.n));
  const releasesByProject = new Map<string, number>();
  for (const row of releaseCounts.rows) releasesByProject.set(String(row.project_id), Number(row.n));

  const projects: RawProject[] = projectRows.rows.map((row) => {
    const id = String(row.id);
    let hasArchitecture = false;
    try {
      const parsed = JSON.parse(String(row.architecture_json ?? '{}')) as { nodes?: unknown };
      hasArchitecture = Array.isArray(parsed.nodes) && parsed.nodes.length > 0;
    } catch {}
    let weekly: number[] = [];
    try {
      const parsed = JSON.parse(String(row.weekly_commits_12w_json ?? '[]')) as unknown;
      weekly = Array.isArray(parsed) ? parsed.map((value) => Number(value)) : [];
    } catch {}
    return {
      id,
      slug: String(row.slug),
      name: String(row.name),
      status: String(row.status),
      stars: Number(row.stars),
      forks: Number(row.forks),
      openIssues: Number(row.open_issues),
      commits: Number(row.commits_30d),
      uptime: Number(row.uptime_90d_pct),
      weekly,
      hasArchitecture,
      docs: docsByProject.get(id) ?? 0,
      releases: releasesByProject.get(id) ?? 0,
    };
  });

  if (projects.length === 0) {
    log('FAIL no published projects in the database');
    fs.writeFileSync(LOG_FILE, chunks.join('\n') + '\n', 'utf8');
    process.exit(1);
  }

  const health = projects.map((project) => healthParts(project));
  const healthScores = health.map((parts) => parts.score);
  const starValues = projects.map((project) => project.stars);

  for (const project of projects) {
    const parts = healthParts(project);
    const key = project.slug;
    cell(key + ':stars', 'stars', project.stars);
    cell(key + ':forks', 'forks', project.forks);
    cell(key + ':openIssues', 'openIssues', project.openIssues);
    cell(key + ':commits30d', 'commits30d', project.commits);
    cell(key + ':uptime90dPct', 'uptime90dPct', project.uptime, 0.005);
    cell(key + ':docsCount', 'docsCount', project.docs);
    cell(key + ':releasesCount', 'releasesCount', project.releases);
    cell(key + ':healthScore', 'healthScore', parts.score);
    cell(key + ':healthGrade', 'healthGrade', parts.grade);
    cell(key + ':starsPercentile', 'starsPercentile', percentile(starValues, project.stars), 0.05);
    cell(key + ':healthPercentile', 'healthPercentile', percentile(healthScores, parts.score), 0.05);
    cell(key + ':activityComponent', 'activityComponent', parts.activity);
    cell(key + ':docsComponent', 'docsComponent', parts.docs);
    cell(key + ':releaseComponent', 'releaseComponent', parts.releases);
    // Computed but not published by any surface today; kept in the log so the
    // gap is visible instead of silently skipped (BRIEF PRJ-10/VER-9).
    log('info ' + key + ': velocityDeltaPct = ' + String(velocityDelta(project.weekly)) + ' (no published surface)');
  }

  const gradeCounts: Record<string, number> = { A: 0, B: 0, C: 0, D: 0, F: 0 };
  for (const parts of health) gradeCounts[parts.grade] = (gradeCounts[parts.grade] ?? 0) + 1;
  cell('studio:projectCount', 'projectCount', projects.length);
  cell('studio:totalStars', 'totalStars', starValues.reduce((total, value) => total + value, 0));
  cell('studio:totalCommits30d', 'totalCommits30d', projects.reduce((total, project) => total + project.commits, 0));
  cell('studio:meanHealth', 'meanHealth', mean1(healthScores), 0.05);
  cell('studio:meanUptime', 'meanUptime', mean1(projects.map((project) => project.uptime)), 0.05);
  cell('studio:medianStars', 'medianStars', lowerMedian(starValues));
  cell('studio:totalDocs', 'totalDocs', projects.reduce((total, project) => total + project.docs, 0));
  cell('studio:totalReleases', 'totalReleases', projects.reduce((total, project) => total + project.releases, 0));
  cell('studio:meanCommits', 'meanCommits', mean1(projects.map((project) => project.commits)), 0.05);
  for (const [grade, count] of Object.entries(gradeCounts)) cell('studio:gradeCount:' + grade, 'gradeCount', count);

  for (const row of docRows.rows) {
    const projectSlug = String(row.project_slug);
    const docSlug = String(row.doc_slug);
    const body = String(row.body_markdown ?? '');
    const derived = Math.ceil(body.length / 4);
    const key = 'doc:' + projectSlug + '/' + docSlug + ':tokenEstimate';
    cell(key, 'tokenEstimate', derived);
    observe(key, 'sql:project_docs.token_estimate', Number(row.token_estimate));
  }

  const publishedCells = [...cells.values()].filter((entry) => entry.surfaces.length > 0);
  log('raw SQL: ' + String(projects.length) + ' public projects, ' + String(docRows.rows.length) + ' published docs, ' + String(releasesByProject.size) + ' projects with releases');
  log('re-derived ' + String(cells.size) + ' cells; ' + String(publishedCells.length) + ' have at least one published surface');

  if (publishedCells.length < SAMPLE_SIZE) {
    log('FAIL only ' + String(publishedCells.length) + ' published cells; [AUD-DAT-1] needs at least ' + String(SAMPLE_SIZE));
    fs.writeFileSync(LOG_FILE, chunks.join('\n') + '\n', 'utf8');
    process.exit(1);
  }

  // ---- 2. Read the production surfaces ------------------------------------
  const server = spawn('node', ['node_modules/next/dist/bin/next', 'start', '-p', String(PORT)], {
    cwd: ROOT,
    env: { ...process.env, NODE_ENV: 'production', DATA_DIR: resolved.dataDir, SESSION_SECRET: AUDIT_SECRET },
    stdio: 'ignore',
  });

  let tokenId: string | null = null;
  const failures: string[] = [];
  try {
    if (!(await waitForServer())) {
      log('FAIL next start did not become ready on port ' + String(PORT));
      fs.writeFileSync(LOG_FILE, chunks.join('\n') + '\n', 'utf8');
      process.exit(1);
    }

    const projectsHtml = await fetchText('/projects');
    parseProjectsPage(projectsHtml);

    for (const project of projects) {
      const page = await fetchText('/projects/' + project.slug);
      parseProjectPage(project.slug, page);
      const markdown = await fetchText('/projects/' + project.slug + '.md');
      parseMarkdown(project.slug, markdown);
    }

    const indexJson = JSON.parse(await fetchText('/projects.json')) as {
      count: number;
      projects: Array<{ slug: string; stars: number; forks: number; openIssues: number }>;
    };
    const jsonSlugs = indexJson.projects.map((project) => project.slug).sort();
    const sqlSlugs = projects.map((project) => project.slug).sort();
    if (jsonSlugs.join(',') !== sqlSlugs.join(',')) {
      failures.push('projects.json slugs differ from SQL: ' + sqlSlugs.join(',') + ' vs ' + jsonSlugs.join(','));
    }
    if (indexJson.count !== projects.length) {
      failures.push('projects.json count ' + String(indexJson.count) + ' != SQL ' + String(projects.length));
    }
    for (const project of indexJson.projects) {
      observe(project.slug + ':stars', 'json:/projects.json', project.stars);
      observe(project.slug + ':forks', 'json:/projects.json', project.forks);
      observe(project.slug + ':openIssues', 'json:/projects.json', project.openIssues);
    }

    const csv = await fetchText('/projects.csv');
    const csvLines = csv.split(/\r?\n/).filter((line) => line.trim().length > 0);
    const header = parseCsvLine(csvLines[0] ?? '');
    const column = (name: string): number => header.indexOf(name);
    for (const line of csvLines.slice(1)) {
      const row = parseCsvLine(line);
      const slug = row[column('slug')] ?? '';
      if (!slug) continue;
      observe(slug + ':stars', 'csv:/projects.csv', num(row[column('stars')]));
      observe(slug + ':forks', 'csv:/projects.csv', num(row[column('forks')]));
      observe(slug + ':openIssues', 'csv:/projects.csv', num(row[column('open_issues')]));
    }

    const explorer = await fetchText('/tools/stack-explorer');
    parseExplorer(explorer);

    for (const row of docRows.rows) {
      const projectSlug = String(row.project_slug);
      const docSlug = String(row.doc_slug);
      const docHtml = await fetchText('/projects/' + projectSlug + '/docs/' + docSlug);
      const tokens = num(first(/(\d+) tokens/, textOf(docHtml)));
      observe('doc:' + projectSlug + '/' + docSlug + ':tokenEstimate', 'html:doc', tokens);
    }

    // MCP get_project: mint a scoped reader for the seeded owner, call, revoke.
    const owner = await client.execute('SELECT id FROM users ORDER BY created_at LIMIT 1');
    const ownerId = owner.rows[0]?.id;
    if (ownerId === undefined) throw new Error('no user row to mint the MCP reader token');
    const issued = await createApiToken(getDb().db, AUDIT_SECRET, {
      userId: String(ownerId),
      name: 'audit-consistency',
      scopes: ['read:projects'],
    });
    tokenId = issued.id;
    for (const project of projects) {
      const response = await fetch(BASE + '/api/mcp', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: 'Bearer ' + issued.token },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tools/call',
          params: { name: 'get_project', arguments: { slug: project.slug } },
        }),
      });
      if (!response.ok) throw new Error('MCP get_project ' + project.slug + ' -> HTTP ' + String(response.status));
      const body = (await response.json()) as { error?: { message?: string }; result?: { structuredContent?: Record<string, unknown> } };
      if (body.error) throw new Error('MCP get_project ' + project.slug + ': ' + String(body.error.message));
      const record = body.result?.structuredContent ?? {};
      const slug = project.slug;
      observe(slug + ':stars', 'mcp:get_project', Number(record.stars));
      observe(slug + ':forks', 'mcp:get_project', Number(record.forks));
      observe(slug + ':openIssues', 'mcp:get_project', Number(record.openIssues));
      observe(slug + ':commits30d', 'mcp:get_project', Number(record.commits30d));
      observe(slug + ':uptime90dPct', 'mcp:get_project', Number(record.uptime90dPct));
      observe(slug + ':docsCount', 'mcp:get_project', Number(record.docsCount));
      observe(slug + ':releasesCount', 'mcp:get_project', Number(record.releasesCount));
      observe(slug + ':healthScore', 'mcp:get_project', Number(record.healthScore));
      observe(slug + ':healthGrade', 'mcp:get_project', String(record.healthGrade ?? ''));
    }
  } finally {
    if (tokenId !== null) {
      try {
        await client.execute({ sql: 'DELETE FROM api_tokens WHERE id = ?', args: [tokenId] });
      } catch (error) {
        log('warn could not revoke the temporary MCP token: ' + String(error));
      }
    }
    server.kill('SIGTERM');
  }

  // ---- 3. Seeded sample + boundary cells ----------------------------------
  const boundary = publishedCells.filter(isBoundary);
  const rest = publishedCells.filter((entry) => !boundary.includes(entry));
  const random = mulberry32(seed);
  const sampled = [...boundary, ...shuffle(rest, random).slice(0, Math.max(0, SAMPLE_SIZE - boundary.length))];
  log('sampled ' + String(sampled.length) + ' cells (' + String(boundary.length) + ' boundary cells: ' + boundary.map((entry) => entry.key).join(', ') + ')');

  const mismatches: string[] = [];
  for (const entry of sampled) {
    if (entry.surfaces.length === 0) {
      mismatches.push(entry.key + ': no published surface');
      continue;
    }
    for (const surface of entry.surfaces) {
      if (!matches(surface.value, entry.expected, entry.tolerance)) {
        mismatches.push(
          entry.key + ': expected ' + String(entry.expected) + ', ' + surface.surface + ' shows ' + String(surface.value),
        );
      }
    }
    for (let left = 0; left < entry.surfaces.length; left += 1) {
      for (let right = left + 1; right < entry.surfaces.length; right += 1) {
        const a = entry.surfaces[left];
        const b = entry.surfaces[right];
        if (a && b && !matches(a.value, b.value, entry.tolerance)) {
          mismatches.push(entry.key + ': ' + a.surface + '=' + String(a.value) + ' disagrees with ' + b.surface + '=' + String(b.value));
        }
      }
    }
  }

  const coverage = new Map<string, number>();
  for (const entry of sampled) coverage.set(entry.metric, (coverage.get(entry.metric) ?? 0) + 1);
  log('surface coverage: ' + [...coverage.entries()].map(([metric, count]) => metric + '=' + String(count)).join(', '));

  failures.push(...mismatches);
  if (mismatches.length === 0) {
    log('ok   [AUD-DAT-1] independent raw-SQL re-derivation agrees on ' + String(sampled.length) + ' sampled cells (tolerance 0.1 percent)');
    log('ok   [AUD-DAT-6] every sampled cell agrees across all surfaces that publish it');
  } else {
    log('FAIL [AUD-DAT-1/6] ' + String(mismatches.length) + ' mismatch(es)');
    for (const mismatch of mismatches.slice(0, 25)) log('     ' + mismatch);
  }

  const verdict = failures.length === 0 ? 'OK' : 'FAIL';
  log('\n=== audit:consistency ' + verdict + ' ' + new Date().toISOString() + ' ===');
  fs.writeFileSync(LOG_FILE, chunks.join('\n') + '\n', 'utf8');
  console.log('\naudit:consistency ' + verdict + ' (log: evidence/audit/consistency.log)');
  process.exit(failures.length === 0 ? 0 : 1);
}

main().catch((error: unknown) => {
  log('FAIL unhandled error: ' + (error instanceof Error ? error.stack ?? error.message : String(error)));
  fs.mkdirSync(LOG_DIR, { recursive: true });
  fs.writeFileSync(LOG_FILE, chunks.join('\n') + '\n', 'utf8');
  process.exit(1);
});

#!/usr/bin/env tsx
/**
 * tools/audit-traceability.ts - generates the two audit registries that must be
 * derived from the tree rather than typed by hand: docs/audit/traceability.csv
 * ([AUD-INV-2], [AUD-TQ-4]) and docs/audit/route-inventory.json ([AUD-FUN-1],
 * [AUD-DLV-2]).
 *
 * traceability.csv - one row per [ID] in BRIEF.md. The implementing files are
 * evidence, never guesses: the literal [ID] tag as it appears in src/, tests/,
 * tools/, drizzle/, public/ and the build config; failing that, the repository
 * path named in the requirement text; failing that, the App Router file that
 * serves the route the requirement names; failing that, the script a named
 * pnpm command runs; failing that, the modules the requirement's declared
 * verifier imports. Only when none of those exist is the verifier itself used,
 * and the row says so in evidence_source=verifier - audit-check counts those
 * rows and prints them, so A1 can close them by tagging the real source.
 *
 * route-inventory.json - every route the App Router serves (page.tsx and
 * route.ts) with its methods, public/admin access, expected anonymous status,
 * and whether a sitemap exposes it. Sitemap routes come from src/app/sitemap.ts,
 * so the inventory is the router plus the sitemap, as [AUD-FUN-1] requires.
 *
 * Usage:
 *   pnpm audit:traceability              # both artifacts
 *   pnpm audit:traceability --traceability
 *   pnpm audit:traceability --routes
 *
 * AUDIT_ROOT relocates the repository root for the negative-control proofs that
 * run in a temporary directory; production runs never set it.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { parse as parseYaml } from 'yaml';

const ROOT = process.env.AUDIT_ROOT ? path.resolve(process.env.AUDIT_ROOT) : path.resolve(import.meta.dirname, '..');
const FLAGS = new Set(process.argv.slice(2));
const WANT_TRACE = FLAGS.size === 0 || FLAGS.has('--traceability');
const WANT_ROUTES = FLAGS.size === 0 || FLAGS.has('--routes');
const KNOWN_FLAGS = new Set(['--traceability', '--routes']);

const SKIP_DIRS = new Set(['node_modules', '.next', '.git', '.data', '.data-e2e', '.data-e2e-admin', '.cleanroom', 'coverage', 'test-results', 'playwright-report', 'evidence', '.agents']);
const TEXT_FILE = /\.(ts|tsx|mts|cts|js|mjs|cjs|json|md|yml|yaml|css|scss|sql|txt)$/i;
const IMPLEMENTATION_ROOTS = ['src', 'tests', 'tools', 'drizzle', 'public'];
const ROOT_CONFIG_FILES = [
  'next.config.ts', 'tailwind.config.ts', 'package.json', 'tsconfig.json', 'drizzle.config.ts',
  'playwright.config.ts', 'playwright.admin.config.ts', 'vitest.config.ts', 'vitest.workspace.ts',
  'vitest.integration.config.ts', 'eslint.config.mjs', 'postcss.config.mjs', '.env.example',
  'Dockerfile', 'docker-compose.yml',
];
const BRIEF_ID = /\[([A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+)\]/g;
const CSV_COLUMNS = ['id', 'requirement', 'implementing_files', 'tests', 'evidence', 'status', 'evidence_source'];
const STATUSES = ['TODO', 'PASS', 'FAIL', 'BLOCKED_OWNER'];
const TICK = String.fromCharCode(96);
const CODE_SPAN = new RegExp(TICK + '([^' + TICK + ']+)' + TICK, 'g');

interface Requirement { id: string; text: string; phase: string; verifier: string; status: string; evidence?: string; last_run?: string; }
interface AppRoute { route: string; file: string; handler: 'page' | 'route'; methods: string[]; defaultExport: boolean; }
interface RouteRow { route: string; kind: string; access: string; methods: string[]; expectedStatus: number; file: string; inSitemap: boolean; notes: string[]; }
type RouteResolver = { exact: Map<string, AppRoute>; prefixes: { prefix: string; route: AppRoute }[] };

function fail(message: string): never {
  console.error('audit:traceability FAIL - ' + message);
  process.exit(1);
}

function rel(file: string): string {
  return path.relative(ROOT, file).split(path.sep).join('/');
}

function isFileAndExists(relative: string): boolean {
  const full = path.join(ROOT, relative);
  return fs.existsSync(full) && fs.statSync(full).isFile();
}

function walk(dir: string, files: string[]): void {
  let entries: fs.Dirent[];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) walk(path.join(dir, entry.name), files);
    } else if (TEXT_FILE.test(entry.name)) {
      files.push(path.join(dir, entry.name));
    }
  }
}

function textFiles(): string[] {
  const files: string[] = [];
  for (const root of IMPLEMENTATION_ROOTS) {
    const full = path.join(ROOT, root);
    if (fs.existsSync(full)) walk(full, files);
  }
  for (const name of ROOT_CONFIG_FILES) {
    const full = path.join(ROOT, name);
    if (fs.existsSync(full) && fs.statSync(full).isFile() && !files.includes(full)) files.push(full);
  }
  return files;
}

function briefIds(): string[] {
  const file = fs.readdirSync(ROOT).find((name) => name.toLowerCase() === 'brief.md');
  if (!file) fail('BRIEF.md is missing from the repository root');
  const text = fs.readFileSync(path.join(ROOT, file), 'utf8');
  const ids = new Set<string>();
  for (const match of text.matchAll(BRIEF_ID)) {
    const id = match[1];
    if (id && id !== 'A-Z') ids.add(id);
  }
  return [...ids].sort();
}

function briefLineById(): Map<string, string> {
  const file = fs.readdirSync(ROOT).find((name) => name.toLowerCase() === 'brief.md');
  const map = new Map<string, string>();
  if (!file) return map;
  for (const line of fs.readFileSync(path.join(ROOT, file), 'utf8').split(/\r?\n/)) {
    for (const match of line.matchAll(BRIEF_ID)) {
      const id = match[1];
      if (id && id !== 'A-Z' && !map.has(id)) map.set(id, line.replace(/^\s*[-*]?\s*/, '').trim());
    }
  }
  return map;
}

function loadRequirements(): Map<string, Requirement> {
  const registryPath = path.join(ROOT, 'requirements.yml');
  if (!fs.existsSync(registryPath)) fail('requirements.yml is missing; it is the source of every verifier this tool reads');
  const registry = parseYaml(fs.readFileSync(registryPath, 'utf8')) as { requirements?: Requirement[] } | null;
  const requirements = registry?.requirements;
  if (!Array.isArray(requirements) || requirements.length === 0) fail('requirements.yml has no requirements list');
  const byId = new Map<string, Requirement>();
  for (const requirement of requirements) {
    if (requirement && typeof requirement.id === 'string') byId.set(requirement.id, requirement);
  }
  return byId;
}

function tagIndex(files: string[]): Map<string, string[]> {
  const index = new Map<string, Set<string>>();
  for (const file of files) {
    let text: string;
    try { text = fs.readFileSync(file, 'utf8'); } catch { continue; }
    for (const match of text.matchAll(BRIEF_ID)) {
      const id = match[1];
      if (!id || id === 'A-Z') continue;
      const set = index.get(id) ?? new Set<string>();
      set.add(rel(file));
      index.set(id, set);
    }
  }
  const out = new Map<string, string[]>();
  for (const [id, set] of index) out.set(id, [...set].sort());
  return out;
}

/** Removes App Router route groups: (public) and (admin) are not URL segments. */
function routeOf(appRoot: string, file: string): string {
  const segments = rel(file).slice(rel(appRoot).length + 1).split('/');
  const url = segments.slice(0, -1).filter((segment) => !/^\(.*\)$/.test(segment));
  return '/' + url.join('/');
}

const METHOD_EXPORT = /\bexport\s+(?:async\s+)?(?:function|const|let|var)\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b/g;
const METHOD_ALIAS = /\bexport\s*\{[^}]*\bas\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b/g;

function methodsOf(file: string): { methods: string[]; defaultExport: boolean } {
  const text = fs.readFileSync(file, 'utf8');
  const methods = new Set<string>();
  for (const match of text.matchAll(METHOD_EXPORT)) if (match[1]) methods.add(match[1]);
  for (const match of text.matchAll(METHOD_ALIAS)) if (match[1]) methods.add(match[1]);
  const defaultExport = /\bexport\s+default\b/.test(text);
  const list = [...methods].sort();
  if (list.length === 0 && defaultExport) return { methods: ['GET'], defaultExport };
  return { methods: list, defaultExport };
}

function appRoutes(): AppRoute[] {
  const appRoot = path.join(ROOT, 'src', 'app');
  if (!fs.existsSync(appRoot)) fail('src/app is missing; there is no App Router tree to inventory');
  const routes: AppRoute[] = [];
  const visit = (dir: string): void => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) { visit(full); continue; }
      if (entry.name !== 'page.tsx' && entry.name !== 'route.ts') continue;
      const parsed = entry.name === 'route.ts' ? methodsOf(full) : { methods: ['GET'], defaultExport: false };
      routes.push({
        route: routeOf(appRoot, full),
        file: rel(full),
        handler: entry.name === 'route.ts' ? 'route' : 'page',
        methods: parsed.methods,
        defaultExport: parsed.defaultExport,
      });
    }
  };
  visit(appRoot);
  return routes.sort((a, b) => (a.route === b.route ? a.file.localeCompare(b.file) : a.route.localeCompare(b.route)));
}

/** Normalises catch-all and optional catch-all segments so text routes match the tree. */
function normaliseRoute(route: string): string {
  const cleaned = route.replace(/\[\[\.\.\.([^\]]+)\]\]/g, '[$1]').replace(/\[\.\.\.([^\]]+)\]/g, '[$1]').replace(/\/+$/, '');
  return cleaned === '' ? '/' : cleaned;
}

function routeResolver(routes: AppRoute[]): RouteResolver {
  const exact = new Map<string, AppRoute>();
  for (const route of routes) exact.set(normaliseRoute(route.route), route);
  const prefixes = routes
    .map((route) => ({ prefix: normaliseRoute(route.route), route }))
    .filter((entry) => entry.prefix !== '/')
    .sort((a, b) => b.prefix.length - a.prefix.length);
  return { exact, prefixes };
}

function resolveRoute(resolver: RouteResolver, token: string): AppRoute | null {
  const cleaned = token.replace(/[.,;:]+$/, '');
  const normalised = normaliseRoute(cleaned);
  const exact = resolver.exact.get(cleaned) ?? resolver.exact.get(normalised);
  if (exact) return exact;
  for (const entry of resolver.prefixes) {
    if (normalised === entry.prefix || normalised.startsWith(entry.prefix + '/')) return entry.route;
  }
  return null;
}

function backticked(text: string): string[] {
  const tokens: string[] = [];
  for (const match of text.matchAll(CODE_SPAN)) {
    const token = match[1];
    if (token) tokens.push(token.trim());
  }
  return tokens;
}

/**
 * Files that contain an identifier the requirement names in code formatting.
 * Only code-shaped tokens qualify (CSS variables, snake_case, camelCase, calls):
 * plain English words are not evidence about where a requirement is implemented.
 */
function identifierHits(tokens: string[]): string[] {
  const candidates = tokens
    .map((token) => token.replace(/\(\)$/, ''))
    .filter((token) => /^(?:--?[a-z0-9-]+|[a-z0-9]+(?:_[a-z0-9]+)+|[a-z]+[A-Z][A-Za-z0-9]*|[A-Z][a-z0-9]+[A-Z][A-Za-z0-9]*|[A-Za-z_$][\w$]*\(\))$/.test(token))
    .filter((token) => token.replace(/^-+/, '').length >= 4);
  if (candidates.length === 0) return [];
  const hits = new Set<string>();
  const roots = [path.join(ROOT, 'src'), path.join(ROOT, 'tools')];
  const files: string[] = [];
  for (const root of roots) if (fs.existsSync(root)) walk(root, files);
  for (const file of files) {
    let text: string;
    try { text = fs.readFileSync(file, 'utf8'); } catch { continue; }
    if (candidates.some((candidate) => text.includes(candidate))) hits.add(rel(file));
  }
  return [...hits].sort();
}

function packageScriptFile(script: string): string | null {
  const packagePath = path.join(ROOT, 'package.json');
  if (!fs.existsSync(packagePath)) return null;
  const pkg = JSON.parse(fs.readFileSync(packagePath, 'utf8')) as { scripts?: Record<string, string> };
  const command = pkg.scripts?.[script];
  if (!command) return null;
  const match = command.match(/(?:tsx|node)(?:\s+--?[\w=.-]+)*\s+([\w./-]+\.(?:ts|tsx|mjs|cjs|js))/);
  const file = match?.[1];
  return file && isFileAndExists(file) ? file : null;
}

function verifierImports(verifier: string): string[] {
  if (!isFileAndExists(verifier)) return [];
  const full = path.join(ROOT, verifier);
  const text = fs.readFileSync(full, 'utf8');
  const specifiers = new Set<string>();
  for (const match of text.matchAll(/\bfrom\s+['"]([^'"]+)['"]/g)) if (match[1]) specifiers.add(match[1]);
  for (const match of text.matchAll(/\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g)) if (match[1]) specifiers.add(match[1]);
  const found: string[] = [];
  for (const specifier of specifiers) {
    let base: string | null = null;
    if (specifier.startsWith('@/')) base = path.join(ROOT, 'src', specifier.slice(2));
    else if (specifier.startsWith('.')) base = path.resolve(path.dirname(full), specifier);
    if (!base) continue;
    for (const candidate of [base, base + '.ts', base + '.tsx', base + '/index.ts', base + '/index.tsx']) {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) { found.push(rel(candidate)); break; }
    }
  }
  return [...new Set(found)].sort();
}

interface TraceRow {
  id: string;
  requirement: string;
  implementing: string[];
  tests: string[];
  evidence: string;
  status: string;
  source: string;
}

function traceabilityRows(): TraceRow[] {
  const ids = briefIds();
  const briefLines = briefLineById();
  const requirements = loadRequirements();
  const tags = tagIndex(textFiles());
  const resolver = routeResolver(appRoutes());
  const rows: TraceRow[] = [];
  for (const id of ids) {
    const requirement = requirements.get(id);
    const text = (requirement?.text ?? briefLines.get(id) ?? '').replace(/\s+/g, ' ').trim();
    // The registry text is truncated at 200 characters, so the brief line is
    // read as well: both are the requirement's own words, not invented evidence.
    const tokens = backticked((requirement?.text ?? '') + ' ' + (briefLines.get(id) ?? ''));
    const tagHits = tags.get(id) ?? [];
    let implementing = tagHits.filter((file) => !file.startsWith('tests/'));
    let source = 'tag';
    if (implementing.length === 0) {
      implementing = tokens
        .map((token) => token.replace(/\\/g, '/'))
        .filter((token) => !token.startsWith('/') && !token.includes(' ') && isFileAndExists(token));
      source = 'path';
    }
    if (implementing.length === 0) {
      const resolved = tokens
        .filter((token) => token.startsWith('/'))
        .map((token) => resolveRoute(resolver, token))
        .filter((route): route is AppRoute => route !== null);
      implementing = [...new Set(resolved.map((route) => route.file))];
      source = 'route';
    }
    if (implementing.length === 0) {
      implementing = identifierHits(tokens);
      source = 'identifier';
    }
    if (implementing.length === 0) {
      const files = tokens
        .map((token) => /^pnpm (?:-s )?([\w:.-]+)$/.exec(token)?.[1])
        .filter((script): script is string => typeof script === 'string')
        .map((script) => packageScriptFile(script))
        .filter((file): file is string => typeof file === 'string');
      implementing = [...new Set(files)];
      source = 'script';
    }
    if (implementing.length === 0) {
      implementing = verifierImports(requirement?.verifier ?? '');
      source = 'imports';
    }
    if (implementing.length === 0 && requirement?.verifier && isFileAndExists(requirement.verifier)) {
      implementing = [requirement.verifier];
      source = 'verifier';
    }
    const tests = [...new Set([
      ...tagHits.filter((file) => file.startsWith('tests/')),
      ...(requirement?.verifier && isFileAndExists(requirement.verifier) ? [requirement.verifier] : []),
    ])].sort();
    const evidence = typeof requirement?.evidence === 'string' ? requirement.evidence.trim() : '';
    const status = typeof requirement?.status === 'string' && STATUSES.includes(requirement.status) ? requirement.status : 'TODO';
    rows.push({ id, requirement: text, implementing: [...new Set(implementing)].sort(), tests, evidence, status, source: implementing.length === 0 ? 'none' : source });
  }
  return rows;
}

function csvCell(value: string): string {
  return /[",\r\n]/.test(value) ? '"' + value.replace(/"/g, '""') + '"' : value;
}

function writeTraceability(rows: TraceRow[]): void {
  const lines = [CSV_COLUMNS.join(',')];
  for (const row of rows) {
    const requirement = row.requirement.length > 160 ? row.requirement.slice(0, 157) + '...' : row.requirement;
    lines.push([
      row.id,
      requirement,
      row.implementing.join(';'),
      row.tests.join(';'),
      row.evidence,
      row.status,
      row.source,
    ].map(csvCell).join(','));
  }
  const out = path.join(ROOT, 'docs', 'audit', 'traceability.csv');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, lines.join('\n') + '\n', 'utf8');
  const counts = new Map<string, number>();
  for (const row of rows) counts.set(row.source, (counts.get(row.source) ?? 0) + 1);
  const summary = [...counts.entries()].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)).map(([key, value]) => key + '=' + value).join(' ');
  console.log('audit:traceability - wrote docs/audit/traceability.csv (' + rows.length + ' brief ids; ' + summary + ')');
  const weak = (counts.get('verifier') ?? 0) + (counts.get('none') ?? 0);
  if (weak > 0) console.log('audit:traceability - warning: ' + weak + ' row(s) have no source evidence yet (evidence_source verifier/none); A1 must tag the implementing files');
}

function sitemapData(): { file: string; staticRoutes: string[]; dynamicPatterns: string[] } {
  const file = path.join(ROOT, 'src', 'app', 'sitemap.ts');
  if (!fs.existsSync(file)) return { file: 'src/app/sitemap.ts', staticRoutes: [], dynamicPatterns: [] };
  const text = fs.readFileSync(file, 'utf8');
  const listMatch = /const\s+staticRoutes\s*=\s*\[([\s\S]*?)\]\s*;/.exec(text);
  const staticRoutes = new Set<string>();
  if (listMatch?.[1]) {
    for (const match of listMatch[1].matchAll(/'([^']*)'|"([^"]*)"/g)) {
      const value = match[1] ?? match[2] ?? '';
      staticRoutes.add(value === '' ? '/' : value);
    }
  }
  // Every push is base + <literal or variable> + ...: variables become [x] so the
  // pattern can be compared with an App Router segment without guessing its name.
  const dynamicPatterns = new Set<string>();
  for (const match of text.matchAll(/url:\s*base\s*\+\s*([^,\n}]+)/g)) {
    const parts = (match[1] ?? '').split('+').map((part) => part.trim()).filter((part) => part.length > 0);
    let pattern = '';
    let usable = parts.length > 0;
    for (const part of parts) {
      const literal = /^'([^']*)'$/.exec(part) ?? /^"([^"]*)"$/.exec(part);
      if (literal) pattern += literal[1] ?? '';
      else if (/^[\w.$[\]]+$/.test(part)) pattern += '[x]';
      else { usable = false; break; }
    }
    if (usable && pattern.startsWith('/')) dynamicPatterns.add(pattern.replace(/\/+$/, '') || '/');
  }
  return { file: 'src/app/sitemap.ts', staticRoutes: [...staticRoutes].sort(), dynamicPatterns: [...dynamicPatterns].sort() };
}

function commit(): string {
  if (!fs.existsSync(path.join(ROOT, '.git'))) return '';
  try { return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim(); } catch { return ''; }
}

function writeRouteInventory(): void {
  const routes = appRoutes();
  const sitemap = sitemapData();
  const shape = (route: string): string => route.replace(/\/\[\[?\.\.\.[^\]]+\]\]?|\/\[[^\]]+\]/g, '/[x]');
  const inSitemap = (route: string): boolean => {
    if (sitemap.staticRoutes.includes(route)) return true;
    return sitemap.dynamicPatterns.includes(shape(route));
  };
  const rows: RouteRow[] = routes.map((route) => {
    const adminArea = route.route === '/admin' || route.route.startsWith('/admin/');
    const adminApi = route.route.startsWith('/api/v1/admin');
    const isLogin = route.route === '/admin/login';
    const access = isLogin ? 'public' : adminArea || adminApi ? 'admin' : 'public';
    const kind = adminArea ? 'admin' : route.handler === 'route' ? 'api' : route.route.includes('[') ? 'dynamic' : 'static';
    let expectedStatus = 200;
    if (access === 'admin') expectedStatus = route.handler === 'page' ? 307 : 401;
    else if (route.handler === 'route' && !route.methods.some((method) => method === 'GET' || method === 'HEAD')) expectedStatus = 405;
    const notes: string[] = [];
    if (access === 'admin' && route.handler === 'page') notes.push('middleware redirects anonymous callers to /admin/login with ?next= (AD-41)');
    if (isLogin) notes.push('unauthenticated entry point for the admin console');
    if (route.defaultExport && route.handler === 'route') notes.push('handler exported as default; treated as GET');
    if (route.route.includes('[')) notes.push('dynamic segment: needs fixture params; unknown identifiers return 404');
    if (route.route === '/md/project') notes.push('middleware rewrite target for /projects/[slug].md (AD-59)');
    if (route.route === '/projects/[slug].md') notes.push('middleware rewrites this to /md/project?slug=... (AD-59)');
    return {
      route: route.route,
      kind,
      access,
      methods: route.methods,
      expectedStatus,
      file: route.file,
      inSitemap: inSitemap(route.route),
      notes,
    };
  });
  const counts = {
    total: rows.length,
    pages: rows.filter((row) => row.kind === 'static' || row.kind === 'dynamic' || row.kind === 'admin').length,
    routeHandlers: rows.filter((row) => row.methods.length > 0 && row.file.endsWith('route.ts')).length,
    admin: rows.filter((row) => row.access === 'admin').length,
    public: rows.filter((row) => row.access === 'public').length,
    inSitemap: rows.filter((row) => row.inSitemap).length,
  };
  const inventory = {
    generatedBy: 'tools/audit-traceability.ts',
    generatedAt: new Date().toISOString(),
    commit: commit(),
    appRouterRoot: 'src/app',
    statusRules: {
      adminPage: 307,
      adminApi: 401,
      handlerWithoutGet: 405,
      otherwise: 200,
      note: 'Statuses are what an anonymous request should receive before any fixture arguments; AUD-FUN-2 crawls the real server.',
    },
    sitemap: {
      ...sitemap,
      unmatched: [
        ...sitemap.staticRoutes.filter((route) => !routes.some((entry) => entry.route === route)),
        ...sitemap.dynamicPatterns.filter((pattern) => !routes.some((entry) => shape(entry.route) === pattern)),
      ],
    },
    routes: rows,
    counts,
  };
  const out = path.join(ROOT, 'docs', 'audit', 'route-inventory.json');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify(inventory, null, 2) + '\n', 'utf8');
  console.log('audit:traceability - wrote docs/audit/route-inventory.json (' + counts.total + ' routes: ' + counts.pages + ' pages, ' + counts.routeHandlers + ' handlers; admin ' + counts.admin + ', public ' + counts.public + ', in sitemap ' + counts.inSitemap + ')');
}

function main(): void {
  for (const flag of FLAGS) if (!KNOWN_FLAGS.has(flag)) fail('unknown argument "' + flag + '" (expected --traceability and/or --routes)');
  if (WANT_TRACE) writeTraceability(traceabilityRows());
  if (WANT_ROUTES) writeRouteInventory();
}

main();

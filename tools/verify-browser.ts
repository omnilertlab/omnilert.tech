#!/usr/bin/env tsx
/**
 * tools/verify-browser.ts - Playwright + axe tier ([VER-2], [VER-11]).
 *
 * Two suites run in sequence, each against its own data directory so one can
 * never read the other's rows:
 *
 *   1. the public suite (playwright.config.ts, `.data-e2e`) across the core
 *      viewports, which is where the [PUB-*] and [DSN-*] browser claims live;
 *   2. the admin console suite (playwright.admin.config.ts, `.data-e2e-admin`)
 *      which signs in through the dev quick-login and exercises [ADM-*].
 *
 * Both steps are mandatory. A red suite fails this script: the phase gate asks
 * for a green browser tier, so silently skipping the admin run would make the
 * gate meaningless.
 *
 * Output summary counts are parsed honestly from Playwright's JSON report.
 * If a suite exits non-zero, it is marked FAIL and lists the failing spec names.
 * Everything is appended to `evidence/verify-browser.log` ([H8]); the log is
 * committed with the phase.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const ROOT = path.resolve(import.meta.dirname, '..');
const LOG_DIR = path.join(ROOT, 'evidence');
const LOG_FILE = path.join(LOG_DIR, 'verify-browser.log');

interface Suite {
  readonly name: string;
  readonly script: string;
  readonly dataDir: string;
  readonly reportPath: string;
  /** Why the suite exists, printed in the log so the log is self-explaining. */
  readonly purpose: string;
}

const SUITES: readonly Suite[] = [
  {
    name: 'public',
    script: 'test:e2e',
    dataDir: '.data-e2e',
    reportPath: 'test-results/playwright-report.json',
    purpose: 'public routes across desktop, tablet, mobile and reduced-motion viewports ([PUB-1], [DSN-1])',
  },
  {
    name: 'admin',
    script: 'test:e2e:admin',
    dataDir: '.data-e2e-admin',
    reportPath: 'test-results/playwright-admin-report.json',
    purpose: 'admin console sign-in, CRUD and refusals through the dev quick-login ([ADM-1], [SEC-3], [SEC-4])',
  },
];

interface PlaywrightStats {
  expected?: number;
  unexpected?: number;
  flaky?: number;
  skipped?: number;
}

interface PlaywrightTest {
  title?: string;
  status?: string;
  results?: Array<{ status?: string }>;
}

interface PlaywrightSuiteNode {
  title?: string;
  file?: string;
  suites?: PlaywrightSuiteNode[];
  specs?: Array<{ title?: string; tests?: PlaywrightTest[]; ok?: boolean }>;
}

interface PlaywrightReport {
  stats?: PlaywrightStats;
  suites?: PlaywrightSuiteNode[];
  errors?: unknown[];
}

function collectFailingSpecs(node: PlaywrightSuiteNode, failures: string[]): void {
  if (node.specs) {
    for (const spec of node.specs) {
      if (spec.ok === false) {
        failures.push((node.file ? node.file + ' > ' : '') + (spec.title ?? 'unnamed spec'));
      }
    }
  }
  if (node.suites) {
    for (const child of node.suites) collectFailingSpecs(child, failures);
  }
}

function parseReport(reportPath: string): { passed: number; failed: number; failingSpecs: string[] } {
  const fullPath = path.resolve(ROOT, reportPath);
  if (!fs.existsSync(fullPath)) return { passed: 0, failed: 0, failingSpecs: [] };
  try {
    const raw = fs.readFileSync(fullPath, 'utf8');
    const data = JSON.parse(raw) as PlaywrightReport;
    const passed = data.stats?.expected ?? 0;
    const failed = data.stats?.unexpected ?? 0;
    const failingSpecs: string[] = [];
    if (data.suites) {
      for (const suite of data.suites) collectFailingSpecs(suite, failingSpecs);
    }
    return { passed, failed, failingSpecs };
  } catch {
    return { passed: 0, failed: 0, failingSpecs: [] };
  }
}

function main(): void {
  fs.mkdirSync(LOG_DIR, { recursive: true });
  const chunks: string[] = [];
  const started = new Date().toISOString();
  chunks.push('=== verify:browser ' + started + ' ===');

  let failed: string | null = null;
  const summary: string[] = [];

  for (const suite of SUITES) {
    const stepStarted = Date.now();
    console.log('\n> ' + suite.name + ' (' + suite.script + ', DATA_DIR=' + suite.dataDir + ')');

    // Remove any stale report before running
    const reportFile = path.resolve(ROOT, suite.reportPath);
    if (fs.existsSync(reportFile)) {
      try { fs.unlinkSync(reportFile); } catch {}
    }

    // Ensure the suite data directory is seeded and migrated
    spawnSync('pnpm', ['-s', 'run', 'db:seed', '--force'], {
      cwd: ROOT,
      encoding: 'utf8',
      shell: true,
      timeout: 60_000,
      env: { ...process.env, DATA_DIR: suite.dataDir },
    });

    const result = spawnSync('pnpm', ['-s', 'run', suite.script], {
      cwd: ROOT,
      encoding: 'utf8',
      shell: true,
      timeout: 1_200_000,
      env: { ...process.env, CI: '1', DATA_DIR: suite.dataDir, E2E_DATA_DIR: suite.dataDir },
    });
    const output = (result.stdout ?? '') + (result.stderr ?? '');
    const seconds = ((Date.now() - stepStarted) / 1000).toFixed(1);
    const verdict = result.status === 0 ? 'PASS' : 'FAIL';

    chunks.push('\n$ pnpm ' + suite.script + '  (DATA_DIR=' + suite.dataDir + ', ' + seconds + 's, exit ' + String(result.status) + ')');
    chunks.push('# ' + suite.purpose);
    chunks.push(output.trimEnd());

    // Parse counts from the Playwright JSON report
    const report = parseReport(suite.reportPath);
    // If the suite exited with an error but the report recorded 0 failed, mark at least 1 failure
    const actualFailed = result.status !== 0 && report.failed === 0 ? 1 : report.failed;
    summary.push(
      '  ' + verdict + '  ' + suite.name.padEnd(7) + ' passed=' + String(report.passed) + ' failed=' + String(actualFailed) +
        '  (' + seconds + 's, DATA_DIR=' + suite.dataDir + ')',
    );
    if (report.failingSpecs.length > 0) {
      for (const spec of report.failingSpecs) {
        summary.push('    x ' + spec);
        chunks.push('# failure: ' + spec);
      }
    }

    if (output.trim().length > 0) console.log(output.trimEnd());
    if (result.status !== 0) {
      failed = suite.name;
      break;
    }
  }

  const finished = new Date().toISOString();
  chunks.push('\n=== summary ===');
  chunks.push(...summary);
  chunks.push('\n=== verify:browser ' + (failed ? 'FAIL at ' + failed : 'OK') + ' ' + finished + ' ===');
  fs.writeFileSync(LOG_FILE, chunks.join('\n') + '\n', 'utf8');

  console.log('\n=== summary ===');
  for (const line of summary) console.log(line);
  console.log('\nverify:browser ' + (failed ? 'FAIL - ' + failed : 'OK') + ' (log: evidence/verify-browser.log)');
  if (failed) process.exit(1);
}

main();

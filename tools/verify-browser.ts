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
import { parseReportFile, summarizeSuite } from './lib/playwright-report';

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

function main(): void {
  fs.mkdirSync(LOG_DIR, { recursive: true });
  const chunks: string[] = [];
  const started = new Date().toISOString();
  chunks.push('=== verify:browser ' + started + ' ===');

  let failed: string | null = null;
  const summary: string[] = [];

  // Both suites run `next start`, so a production build must exist first. verify:fast
  // cleans .next on its way out, which is how a previous run reached Playwright with no
  // build id and surfaced a webServer start failure - a broken gate that looked like a
  // red test. Build once here rather than depending on leftover artifacts.
  console.log('\n> build (pnpm build)');
  const buildStarted = Date.now();
  const build = spawnSync('pnpm', ['-s', 'run', 'build'], {
    cwd: ROOT,
    encoding: 'utf8',
    shell: true,
    timeout: 600_000,
    env: { ...process.env, NODE_ENV: 'production' },
  });
  const buildSeconds = ((Date.now() - buildStarted) / 1000).toFixed(1);
  chunks.push('\n$ pnpm build  (' + buildSeconds + 's, exit ' + String(build.status) + ')');
  if (build.status !== 0) {
    const buildOutput = (build.stdout ?? '') + (build.stderr ?? '');
    chunks.push(buildOutput.trimEnd());
    chunks.push('\n=== verify:browser FAIL at build ' + new Date().toISOString() + ' ===');
    fs.writeFileSync(LOG_FILE, chunks.join('\n') + '\n', 'utf8');
    console.log(buildOutput.trimEnd());
    console.log('\nverify:browser FAIL - build failed (log: evidence/verify-browser.log)');
    process.exit(1);
  }
  console.log('  build OK (' + buildSeconds + 's)');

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

    // Counts come from the Playwright JSON report, and the exit code is authoritative:
    // summarizeSuite refuses to describe a non-zero exit as a pass.
    const report = parseReportFile(path.resolve(ROOT, suite.reportPath));
    const verdictInfo = summarizeSuite(report, result.status ?? null);
    summary.push(
      '  ' + verdict + '  ' + suite.name.padEnd(7) + ' passed=' + String(verdictInfo.passed) + ' failed=' + String(verdictInfo.failed) +
        '  (' + seconds + 's, DATA_DIR=' + suite.dataDir + ')',
    );
    if (!verdictInfo.ok) {
      summary.push('    reason: ' + verdictInfo.reason);
      chunks.push('# verdict: ' + verdictInfo.reason);
    }
    if (verdictInfo.failingSpecs.length > 0) {
      for (const spec of verdictInfo.failingSpecs) {
        summary.push('    x ' + spec);
        chunks.push('# failure: ' + spec);
      }
    }

    if (output.trim().length > 0) console.log(output.trimEnd());
    if (!verdictInfo.ok) {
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
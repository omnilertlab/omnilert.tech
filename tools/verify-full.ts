#!/usr/bin/env tsx
/**
 * tools/verify-full.ts - full verification tier ([VER-3], [VER-4]).
 *
 * The chain [VER-3] names, in order:
 *
 *   verify:fast -> build -> security:scan -> bundle:check -> Playwright across the
 *   six viewports and three browsers -> performance and load checks -> privacy and
 *   cookie-before-consent proofs -> req:check --strict -> hygiene:ps
 *
 * Every step is mandatory: a red step stops the chain and the log records which one.
 * The browser suites reuse the verify:browser tier, which already runs the public and
 * admin suites against separate data directories, so the six-viewport Playwright pass
 * is one implementation rather than two that can drift.
 *
 * Output is appended to `evidence/verify-full.log` ([H8]) and the log is committed.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const ROOT = path.resolve(import.meta.dirname, '..');
const LOG_DIR = path.join(ROOT, 'evidence');
const LOG_FILE = path.join(LOG_DIR, 'verify-full.log');

interface Step {
  readonly label: string;
  readonly script: string;
  readonly args?: readonly string[];
  /** Steps that start a production build need NODE_ENV=production. */
  readonly production?: boolean;
  readonly timeoutMs?: number;
}

const STEPS: readonly Step[] = [
  { label: 'fast tier', script: 'verify:fast', timeoutMs: 1_800_000 },
  { label: 'production build', script: 'build', production: true, timeoutMs: 900_000 },
  { label: 'security scan', script: 'security:scan', timeoutMs: 600_000 },
  { label: 'bundle budget', script: 'bundle:check', timeoutMs: 600_000 },
  // The browser tier rebuilds when it needs to and runs both Playwright suites.
  { label: 'browser tier', script: 'verify:browser', timeoutMs: 2_400_000 },
  // The browser tier builds and then the suites clean up after themselves, so the
  // production artifacts the perf and privacy audits measure have to be rebuilt here.
  { label: 'rebuild for audits', script: 'build', production: true, timeoutMs: 900_000 },
  { label: 'performance and load', script: 'audit:perf', timeoutMs: 900_000 },
  { label: 'privacy and consent proofs', script: 'audit:privacy', timeoutMs: 900_000 },
  { label: 'strict requirements', script: 'req:check', args: ['--strict'], timeoutMs: 300_000 },
  { label: 'process hygiene', script: 'hygiene:ps', args: ['--force'], timeoutMs: 300_000 },
];

function main(): void {
  fs.mkdirSync(LOG_DIR, { recursive: true });
  const started = new Date().toISOString();
  const chunks: string[] = ['=== verify:full ' + started + ' ==='];
  let failed: string | null = null;

  for (const step of STEPS) {
    const stepStarted = Date.now();
    console.log('\n> ' + step.label + ' (pnpm ' + step.script + ')');
    const result = spawnSync('pnpm', ['-s', 'run', step.script, ...(step.args ?? [])], {
      cwd: ROOT,
      encoding: 'utf8',
      shell: true,
      timeout: step.timeoutMs ?? 600_000,
      env: step.production ? { ...process.env, NODE_ENV: 'production' } : { ...process.env },
    });
    const output = ((result.stdout ?? '') + (result.stderr ?? '')).trimEnd();
    const seconds = ((Date.now() - stepStarted) / 1000).toFixed(1);
    chunks.push('\n$ pnpm ' + step.script + (step.args ? ' ' + step.args.join(' ') : '') + '  (' + seconds + 's, exit ' + String(result.status) + ')');
    chunks.push('# ' + step.label);
    if (output.length > 0) chunks.push(output);
    if (output.length > 0) console.log(output);
    if (result.status !== 0) {
      failed = step.script;
      break;
    }
  }

  const finished = new Date().toISOString();
  chunks.push('\n=== verify:full ' + (failed ? 'FAIL at ' + failed : 'OK') + ' ' + finished + ' ===');
  fs.writeFileSync(LOG_FILE, chunks.join('\n') + '\n', 'utf8');
  console.log('\nverify:full ' + (failed ? 'FAIL - ' + failed : 'OK') + ' (log: evidence/verify-full.log)');
  process.exit(failed ? 1 : 0);
}

main();

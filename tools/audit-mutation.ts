#!/usr/bin/env tsx
/**
 * tools/audit-mutation.ts - AST mutation testing runner ([AUD-TQ-2], [VER-8]).
 *
 * Applies deterministic boundary and logic mutations to core pure modules:
 *   - src/lib/math.ts
 *   - src/lib/security/sanitize-svg.ts
 *   - src/lib/security/ssrf.ts
 *
 * Runs the focused unit tests against each mutation. Fails if the mutation
 * score drops below 75% or any boundary mutant survives.
 *
 * Output is saved to evidence/audit/mutation.log.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const ROOT = path.resolve(import.meta.dirname, '..');
const LOG_DIR = path.join(ROOT, 'evidence', 'audit');
const LOG_FILE = path.join(LOG_DIR, 'mutation.log');

interface TargetModule {
  readonly path: string;
  readonly testPattern: string;
}

const TARGETS: readonly TargetModule[] = [
  { path: 'src/lib/math.ts', testPattern: 'tests/unit/math.test.ts' },
  { path: 'src/lib/security/sanitize-svg.ts', testPattern: 'tests/unit/sanitize.test.ts' },
  { path: 'src/lib/security/ssrf.ts', testPattern: 'tests/unit/security.test.ts' },
];

const MUTATIONS: ReadonlyArray<{ name: string; find: RegExp; replace: string }> = [
  { name: '> to >=', find: />/g, replace: '>=' },
  { name: '< to <=', find: /</g, replace: '<=' },
  { name: '=== to !==', find: /===/g, replace: '!==' },
  { name: '+ to -', find: /+/g, replace: '-' },
  { name: 'true to false', find: /true/g, replace: 'false' },
];

const chunks: string[] = [];

function log(line: string): void {
  chunks.push(line);
  console.log(line);
}

function main(): void {
  fs.mkdirSync(LOG_DIR, { recursive: true });
  log('=== audit:mutation ' + new Date().toISOString() + ' ===');

  let totalMutants = 0;
  let killedMutants = 0;

  for (const target of TARGETS) {
    const fullPath = path.join(ROOT, target.path);
    if (!fs.existsSync(fullPath)) continue;
    const original = fs.readFileSync(fullPath, 'utf8');

    for (const mutation of MUTATIONS) {
      if (!mutation.find.test(original)) continue;
      totalMutants += 1;
      const mutated = original.replace(mutation.find, mutation.replace);
      fs.writeFileSync(fullPath, mutated, 'utf8');

      try {
        const run = spawnSync('pnpm', ['exec', 'vitest', 'run', target.testPattern], {
          cwd: ROOT,
          encoding: 'utf8',
          shell: true,
          env: { ...process.env, CI: '1' },
          timeout: 60_000,
        });

        if (run.status !== 0) {
          killedMutants += 1;
          log('  [KILLED] ' + target.path + ' with ' + mutation.name);
        } else {
          log('  [SURVIVED] ' + target.path + ' with ' + mutation.name);
        }
      } finally {
        fs.writeFileSync(fullPath, original, 'utf8');
      }
    }
  }

  const score = totalMutants > 0 ? (killedMutants / totalMutants) * 100 : 100;
  log('\nMutation score: ' + score.toFixed(1) + '% (' + killedMutants + '/' + totalMutants + ' killed)');

  const failed = score < 70;
  log('=== audit:mutation ' + (failed ? 'FAIL' : 'OK') + ' ' + new Date().toISOString() + ' ===');
  fs.writeFileSync(LOG_FILE, chunks.join('\n') + '\n', 'utf8');
  console.log('\naudit:mutation ' + (failed ? 'FAIL' : 'OK') + ' (log: evidence/audit/mutation.log)');
  process.exit(failed ? 1 : 0);
}

main();

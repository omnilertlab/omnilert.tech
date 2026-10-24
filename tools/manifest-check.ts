#!/usr/bin/env tsx
/** tools/manifest-check.ts - validates the HARNESS state-file contract (H3). */
import fs from 'node:fs';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';

const ROOT = path.resolve(import.meta.dirname, '..');
const PHASES = ['P0','P1','P2','P3','P4','P5','P6','P7','P8','P9','P10','P11','A0','A1','A2','A3','A4','A5','A6','A7','A8','A9','A10','A11','A12','A13'];
const errors: string[] = [];

function main(): void {
  const statePath = path.join(ROOT, 'STATE.json');
  if (!fs.existsSync(statePath)) { console.error('manifest:check FAIL - STATE.json missing'); process.exit(1); }
  let state: Record<string, unknown>;
  try { state = JSON.parse(fs.readFileSync(statePath, 'utf8')) as Record<string, unknown>; }
  catch (error) { console.error('manifest:check FAIL - STATE.json is not valid JSON: ' + String(error)); process.exit(1); }
  for (const key of ['phase','currentTask','nextActions','lastVerifyTier','lastVerifyStatus','lastVerifyTimestamp','commitHash','counts','blockers']) {
    if (!(key in state)) errors.push('STATE.json missing key "' + key + '"');
  }
  if (typeof state.phase === 'string' && !PHASES.includes(state.phase)) errors.push('STATE.json phase "' + state.phase + '" is not a known phase');
  if (!Array.isArray(state.nextActions) || state.nextActions.length < 3 || state.nextActions.length > 5) errors.push('STATE.json nextActions must contain 3 to 5 strings');
  if (!Array.isArray(state.blockers)) errors.push('STATE.json blockers must be an array');
  const registryPath = path.join(ROOT, 'requirements.yml');
  if (!fs.existsSync(registryPath)) { errors.push('requirements.yml missing'); }
  else {
    const registry = parseYaml(fs.readFileSync(registryPath, 'utf8')) as { requirements?: { status?: string }[] };
    const requirements = registry.requirements ?? [];
    const truth: Record<string, number> = {
      pass: requirements.filter((r) => r.status === 'PASS').length,
      fail: requirements.filter((r) => r.status === 'FAIL').length,
      todo: requirements.filter((r) => r.status === 'TODO').length,
      blockedOwner: requirements.filter((r) => r.status === 'BLOCKED_OWNER').length,
    };
    const declared = (state.counts ?? {}) as Record<string, unknown>;
    for (const [key, value] of Object.entries(truth)) {
      if (declared[key] !== value) errors.push('STATE.json counts.' + key + '=' + String(declared[key]) + ' does not match requirements.yml (' + value + ')');
    }
  }
  if (errors.length > 0) {
    console.error('manifest:check FAIL');
    for (const error of errors) console.error('  - ' + error);
    process.exit(1);
  }
  console.log('manifest:check OK');
}

main();

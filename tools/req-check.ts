#!/usr/bin/env tsx
/**
 * tools/req-check.ts - Requirements registry validator (HARNESS.md H4).
 *
 * Structural checks (default):
 *  - every [ID] token in BRIEF.md appears in requirements.yml
 *  - no unknown, duplicate, or malformed requirement entries
 *  - every entry has required fields and a valid phase/status
 *
 * Strict checks (--strict), used at completion gates:
 *  - every requirement is PASS or BLOCKED_OWNER
 *  - verifier path exists for every PASS/BLOCKED_OWNER entry
 *  - every PASS entry has a non-empty evidence file on disk
 *
 * Always (any status):
 *  - a declared verifier path must exist on disk (AD-31)
 */
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { parse as parseYaml } from 'yaml';

const ROOT = path.resolve(import.meta.dirname, '..');
const STRICT = process.argv.includes('--strict');

const PHASES = ['P0','P1','P2','P3','P4','P5','P6','P7','P8','P9','P10','P11'];
const STATUSES = ['TODO','PASS','FAIL','BLOCKED_OWNER'];

interface Requirement {
  id: string;
  text: string;
  phase: string;
  verifier: string;
  status: string;
  evidence?: string;
  last_run?: string;
}

/** True when the entry declares a verifier and that path exists on disk (AD-31). */
function fileExists(requirement: Requirement): boolean {
  if (typeof requirement.verifier !== 'string' || requirement.verifier.trim().length === 0) return true;
  return fs.existsSync(path.join(ROOT, requirement.verifier));
}

function briefIdTokens(): Set<string> {
  const file = fs.readdirSync(ROOT).find((f) => f.toLowerCase() === 'brief.md');
  if (!file) throw new Error('BRIEF.md not found in repository root');
  const text = fs.readFileSync(path.join(ROOT, file), 'utf8');
  const ids = new Set<string>();
  const re = /\[([A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+)\]/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text))) {
    const id = match[1];
    if (id && id !== 'A-Z') ids.add(id);
  }
  return ids;
}

function main(): void {
  const errors: string[] = [];
  const warnings: string[] = [];
  const briefIds = briefIdTokens();
  const registryPath = path.join(ROOT, 'requirements.yml');
  if (!fs.existsSync(registryPath)) {
    console.error('req:check FAIL - requirements.yml is missing');
    process.exit(1);
  }
  const registry = parseYaml(fs.readFileSync(registryPath, 'utf8')) as { requirements?: Requirement[] } | null;
  const requirements = registry?.requirements ?? [];
  if (!Array.isArray(requirements) || requirements.length === 0) {
    console.error('req:check FAIL - requirements.yml has no requirements list');
    process.exit(1);
  }
  const seen = new Set<string>();
  const counts: Record<string, number> = { TODO: 0, PASS: 0, FAIL: 0, BLOCKED_OWNER: 0 };
  for (const req of requirements) {
    if (!req || typeof req.id !== 'string') { errors.push('entry without a string id'); continue; }
    if (seen.has(req.id)) errors.push('duplicate id ' + req.id);
    seen.add(req.id);
    if (!briefIds.has(req.id)) errors.push(req.id + ' is not a BRIEF.md requirement id');
    if (typeof req.text !== 'string' || req.text.trim().length === 0) errors.push(req.id + ': missing text');
    if (!PHASES.includes(req.phase)) errors.push(req.id + ': invalid phase "' + req.phase + '"');
    if (!STATUSES.includes(req.status)) errors.push(req.id + ': invalid status "' + req.status + '"');
    if (typeof req.verifier !== 'string' || req.verifier.trim().length === 0) errors.push(req.id + ': missing verifier');
    counts[req.status] = (counts[req.status] ?? 0) + 1;
  }
  for (const id of briefIds) if (!seen.has(id)) errors.push('BRIEF.md id ' + id + ' is missing from requirements.yml');

  // Unconditional verifier-existence pass (AD-31). This runs for EVERY entry that
  // declares a verifier, whatever its status. It exists because the strict loop below
  // reports the TODO status with a `continue` before reaching its own existence check,
  // so a PASS entry whose verifier file had been renamed silently skipped validation
  // when the registry was renumbered (P3: 13 PASS entries cited
  // tests/integration/projects-crud.test.ts and tests/unit/security-primitives.test.ts,
  // neither of which exists). A stale verifier path is a registry defect at any status.
  for (const req of requirements) {
    if (fileExists(req)) continue;
    errors.push(req.id + ': verifier ' + String(req.verifier) + ' does not exist');
  }

  if (STRICT) {
    for (const req of requirements) {
      if (req.status !== 'PASS' && req.status !== 'BLOCKED_OWNER') { errors.push(req.id + ': status ' + req.status + ' (strict requires PASS or BLOCKED_OWNER)'); continue; }
      if (req.verifier && !fs.existsSync(path.join(ROOT, req.verifier))) errors.push(req.id + ': verifier ' + req.verifier + ' does not exist');
      if (req.status === 'PASS') {
        const evidence = typeof req.evidence === 'string' ? req.evidence : '';
        if (!evidence) errors.push(req.id + ': PASS without evidence path');
        else if (!fs.existsSync(path.join(ROOT, evidence)) || fs.statSync(path.join(ROOT, evidence)).size === 0) errors.push(req.id + ': evidence ' + evidence + ' is missing or empty');
      }
    }
  } else {
    for (const req of requirements) {
      if (req.status === 'PASS') {
        const evidence = typeof req.evidence === 'string' ? req.evidence : '';
        if (!evidence || !fs.existsSync(path.join(ROOT, evidence))) warnings.push(req.id + ': PASS without an existing evidence file');
      }
    }
  }
  console.log('req:check - ' + requirements.length + ' requirements (brief tokens: ' + briefIds.size + '), TODO=' + counts.TODO + ' PASS=' + counts.PASS + ' FAIL=' + counts.FAIL + ' BLOCKED_OWNER=' + counts.BLOCKED_OWNER);
  for (const warning of warnings) console.log('warning: ' + warning);
  if (errors.length > 0) {
    console.error('');
    console.error('req:check FAIL - ' + errors.length + ' problem(s):');
    for (const error of errors.slice(0, 60)) console.error('  - ' + error);
    if (errors.length > 60) console.error('  ... and ' + (errors.length - 60) + ' more');
    process.exit(1);
  }
  console.log('req:check OK');
}

main();

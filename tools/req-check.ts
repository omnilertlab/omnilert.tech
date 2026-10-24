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
 *  - a declared verifier path must exist on disk (AD-36)
 */
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { parse as parseYaml } from 'yaml';

const ROOT = path.resolve(import.meta.dirname, '..');
const STRICT = process.argv.includes('--strict');
/**
 * Optional registry override, used ONLY by the negative-control test that plants a
 * deliberately broken registry in a temp directory. Defaults to the real file.
 */
const REGISTRY_PATH = process.env.REQ_REGISTRY ? path.resolve(process.env.REQ_REGISTRY) : path.join(ROOT, 'requirements.yml');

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

/** True when the entry declares a verifier and that path exists on disk (AD-36). */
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
  const registryPath = REGISTRY_PATH;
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

  // Verifier-existence pass for any entry claiming a result (AD-36). Runs in BOTH modes,
  // outside the strict-only block, and does NOT skip on status the way the strict loop
  // below does - that `continue` is what let a renamed verifier hide behind a PASS entry
  // when the registry was renumbered at P3 (13 PASS rows cited paths that did not exist).
  // TODO entries are intentionally exempt: the registry names the tests future phases will
  // create, so only a claim of PASS/BLOCKED_OWNER is required to point at real evidence.
  for (const req of requirements) {
    if (req.status !== 'PASS' && req.status !== 'BLOCKED_OWNER') continue;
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
    // Structural mode keeps its historic tolerance for BOUNDED_OWNER gaps, but a PASS with an
    // empty evidence path or a missing/empty evidence file is an error in BOTH modes (AD-36).
    // Before this, an empty `evidence: ""` slipped through every check and a PASS row could cite
    // no evidence at all while `verify:fast` stayed green - exactly how SEC-3 reached PASS with a
    // blank evidence field at the P4 gate.
    for (const req of requirements) {
      if (req.status !== 'PASS') continue;
      const evidence = typeof req.evidence === 'string' ? req.evidence.trim() : '';
      if (!evidence) { errors.push(req.id + ': PASS without an evidence path'); continue; }
      const full = path.join(ROOT, evidence);
      if (!fs.existsSync(full) || fs.statSync(full).size === 0) errors.push(req.id + ': evidence ' + evidence + ' is missing or empty');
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

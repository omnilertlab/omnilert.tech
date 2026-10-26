#!/usr/bin/env tsx
/**
 * tools/audit-check.ts - validates the three audit registries ([VER-7],
 * [AUD-STT-2], [AUD-INV-2], [AUD-EXT-1], [AUD-EXT-2]).
 *
 * Structural mode (default), run while the audit is in progress:
 *  - every [AUD-*] ID in AUDIT.md is registered in audit-requirements.yml with a
 *    text, an A0-A13 phase, a verifier that exists on disk, a valid status, and
 *    evidence that exists whenever the row claims PASS
 *  - docs/audit/traceability.csv has one row per BRIEF.md [ID], each naming at
 *    least one implementing file and one test/verifier, with every path present
 *  - AUDIT_FINDINGS.yml has no unverified S0-S3 finding, and a VERIFIED finding
 *    names the regression test and commit that prove it
 *
 * Strict mode (--strict, the A13 gate): also requires every audit requirement to
 * be PASS or BLOCKED_OWNER, and fails any traceability row whose evidence_source
 * is verifier/none - a row that names no source file is not traceability.
 *
 * A registry that does not exist fails the check with the exact shape expected;
 * nothing is reported as passing because a file is absent.
 *
 * AUDIT_ROOT relocates the repository root for the negative-control proofs that
 * run in a temporary directory; production runs never set it.
 */
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { parse as parseYaml } from 'yaml';

const ROOT = process.env.AUDIT_ROOT ? path.resolve(process.env.AUDIT_ROOT) : path.resolve(import.meta.dirname, '..');
const STRICT = process.argv.includes('--strict');
const AUDIT_PHASES = ['A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'A9', 'A10', 'A11', 'A12', 'A13'];
const AUDIT_STATUSES = ['TODO', 'PASS', 'FAIL', 'BLOCKED_OWNER'];
const SEVERITIES = ['S0', 'S1', 'S2', 'S3', 'S4'];
const FINDING_STATUSES = ['OPEN', 'FIXED', 'VERIFIED', 'WONTFIX-WITH-JUSTIFICATION'];
const FINDING_TYPES = ['bug', 'security', 'accessibility', 'performance', 'design', 'ux', 'content', 'seo', 'compliance', 'data', 'ops', 'test-gap', 'brief-defect', 'docs'];
const EVIDENCE_SOURCES = ['tag', 'path', 'route', 'identifier', 'script', 'imports', 'verifier', 'none'];
const CSV_COLUMNS = ['id', 'requirement', 'implementing_files', 'tests', 'evidence', 'status', 'evidence_source'];
const BRIEF_ID = /\[([A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+)\]/g;
const AUD_ID = /\[(AUD-[A-Z0-9]+(?:-[A-Z0-9]+)*)\]/g;

const errors: string[] = [];
const warnings: string[] = [];

interface AuditRequirement { id: string; text: string; phase: string; verifier: string; status: string; evidence?: string; last_run?: string; }
interface Finding {
  id: string; title: string; severity: string; type: string; status: string;
  location?: string; requirements?: string[]; fix_commit?: string; regression_test?: string; verified_at?: string;
  justification?: string;
}

function report(message: string): void {
  console.error('  - ' + message);
}

function fileExists(relative: string): boolean {
  if (typeof relative !== 'string' || relative.trim().length === 0) return false;
  const full = path.join(ROOT, relative);
  return fs.existsSync(full) && fs.statSync(full).isFile();
}

function repoRelative(relative: string): boolean {
  if (relative.startsWith('/') || /^[A-Za-z]:[\\/]/.test(relative)) return false;
  return !relative.split(/[\\/]/).includes('..');
}

function briefIds(): Set<string> {
  const name = fs.readdirSync(ROOT).find((entry) => entry.toLowerCase() === 'brief.md');
  if (!name) {
    errors.push('BRIEF.md is missing from the repository root; the traceability matrix cannot be checked');
    return new Set();
  }
  const text = fs.readFileSync(path.join(ROOT, name), 'utf8');
  const ids = new Set<string>();
  for (const match of text.matchAll(BRIEF_ID)) {
    const id = match[1];
    if (id && id !== 'A-Z') ids.add(id);
  }
  return ids;
}

function auditIds(): Set<string> {
  const file = path.join(ROOT, 'AUDIT.md');
  if (!fs.existsSync(file)) {
    console.error('audit:check FAIL - AUDIT.md is missing; it is the source of every [AUD-*] ID');
    process.exit(1);
  }
  const text = fs.readFileSync(file, 'utf8');
  const ids = new Set<string>();
  for (const match of text.matchAll(AUD_ID)) if (match[1]) ids.add(match[1]);
  return ids;
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  const input = text.replace(/^\uFEFF/, '');
  for (let index = 0; index < input.length; index += 1) {
    const character = input[index] as string;
    if (quoted) {
      if (character === '"') {
        if (input[index + 1] === '"') { field += '"'; index += 1; } else { quoted = false; }
      } else field += character;
    } else if (character === '"') quoted = true;
    else if (character === ',') { row.push(field); field = ''; }
    else if (character === '\n') { row.push(field); field = ''; rows.push(row); row = []; }
    else if (character !== '\r') field += character;
  }
  if (field.length > 0 || row.length > 0) { row.push(field); rows.push(row); }
  return rows.filter((entry) => entry.some((cell) => cell.trim().length > 0));
}

function checkAuditRequirements(ids: Set<string>): void {
  const name = 'audit-requirements.yml';
  const file = path.join(ROOT, name);
  const shape = 'a YAML registry with "requirements:" as a list of { id: <an [AUD-*] id in AUDIT.md>, text, phase: A0..A13 (recommended), verifier: <existing repository path>, status: TODO|PASS|FAIL|BLOCKED_OWNER, evidence: <path or empty>, last_run: <ISO timestamp or empty> }';
  if (!fs.existsSync(file)) {
    console.log('audit:check - ' + name + ': MISSING');
    errors.push(name + ' is missing. Expected ' + shape);
    return;
  }
  let registry: { requirements?: AuditRequirement[] } | null;
  try { registry = parseYaml(fs.readFileSync(file, 'utf8')) as { requirements?: AuditRequirement[] } | null; }
  catch (error) { errors.push(name + ' is not valid YAML: ' + String(error)); return; }
  const requirements = registry?.requirements;
  if (!Array.isArray(requirements) || requirements.length === 0) {
    errors.push(name + ' has no "requirements:" list. Expected ' + shape);
    return;
  }
  const seen = new Set<string>();
  const counts: Record<string, number> = { TODO: 0, PASS: 0, FAIL: 0, BLOCKED_OWNER: 0 };
  for (const requirement of requirements) {
    if (!requirement || typeof requirement.id !== 'string' || requirement.id.trim().length === 0) {
      errors.push(name + ': entry without a string id');
      continue;
    }
    const id = requirement.id.trim();
    if (seen.has(id)) errors.push(name + ': duplicate id ' + id);
    seen.add(id);
    if (!ids.has(id)) errors.push(name + ': ' + id + ' is not an [AUD-*] id declared in AUDIT.md');
    if (typeof requirement.text !== 'string' || requirement.text.trim().length === 0) warnings.push(id + ': missing text');
    if (requirement.phase === undefined) warnings.push(id + ': no phase recorded (A0..A13 is recommended)');
    else if (!AUDIT_PHASES.includes(requirement.phase)) errors.push(id + ': invalid phase "' + String(requirement.phase) + '" (expected A0..A13)');
    if (!AUDIT_STATUSES.includes(requirement.status)) errors.push(id + ': invalid status "' + String(requirement.status) + '" (expected TODO|PASS|FAIL|BLOCKED_OWNER)');
    else counts[requirement.status] = (counts[requirement.status] ?? 0) + 1;
    if (typeof requirement.verifier !== 'string' || requirement.verifier.trim().length === 0) {
      errors.push(id + ': missing verifier');
    } else if (!fileExists(requirement.verifier)) {
      errors.push(id + ': verifier ' + requirement.verifier + ' does not exist');
    }
    const evidence = typeof requirement.evidence === 'string' ? requirement.evidence.trim() : '';
    if (requirement.status === 'PASS') {
      if (!evidence) errors.push(id + ': PASS without an evidence path');
      else if (!fileExists(evidence)) errors.push(id + ': evidence ' + evidence + ' is missing or not a file');
      else if (fs.statSync(path.join(ROOT, evidence)).size === 0) errors.push(id + ': evidence ' + evidence + ' is empty');
    } else if (evidence && !fileExists(evidence)) {
      errors.push(id + ': evidence ' + evidence + ' does not exist');
    }
    if (STRICT && requirement.status !== 'PASS' && requirement.status !== 'BLOCKED_OWNER') {
      errors.push(id + ': status ' + String(requirement.status) + ' (strict requires PASS or BLOCKED_OWNER at completion)');
    }
  }
  const missing = [...ids].filter((id) => !seen.has(id)).sort();
  for (const id of missing) errors.push(name + ': ' + id + ' is in AUDIT.md but missing from the registry');
  if (missing.length > 0) warnings.push(name + ': ' + missing.length + ' of ' + ids.size + ' AUDIT.md ids are not registered yet');
  console.log('audit:check - ' + name + ': ' + seen.size + '/' + ids.size + ' AUD ids registered (TODO ' + counts.TODO + ', PASS ' + counts.PASS + ', FAIL ' + counts.FAIL + ', BLOCKED_OWNER ' + counts.BLOCKED_OWNER + ')');
}

function checkTraceability(brief: Set<string>): void {
  const name = 'docs/audit/traceability.csv';
  const file = path.join(ROOT, name);
  const shape = 'a CSV with header ' + CSV_COLUMNS.join(',') + ' and one row per BRIEF.md [ID]; implementing_files and tests hold semicolon-separated repository paths';
  if (!fs.existsSync(file)) {
    console.log('audit:check - ' + name + ': MISSING');
    errors.push(name + ' is missing. Expected ' + shape);
    return;
  }
  const rows = parseCsv(fs.readFileSync(file, 'utf8'));
  const header = (rows.shift() ?? []).map((cell) => cell.trim());
  if (header.join(',') !== CSV_COLUMNS.join(',')) {
    errors.push(name + ' header is "' + header.join(',') + '"; expected "' + CSV_COLUMNS.join(',') + '"');
    return;
  }
  const index = new Map(header.map((column, position) => [column, position]));
  const cell = (row: string[], column: string): string => row[index.get(column) ?? -1]?.trim() ?? '';
  const requirementStatus = new Map<string, string>();
  const requirementsPath = path.join(ROOT, 'requirements.yml');
  if (fs.existsSync(requirementsPath)) {
    const parsed = parseYaml(fs.readFileSync(requirementsPath, 'utf8')) as { requirements?: { id?: string; status?: string }[] } | null;
    for (const requirement of parsed?.requirements ?? []) {
      if (typeof requirement.id === 'string' && typeof requirement.status === 'string') requirementStatus.set(requirement.id, requirement.status);
    }
  }
  const seen = new Set<string>();
  const weak: string[] = [];
  const statuses: Record<string, number> = { TODO: 0, PASS: 0, FAIL: 0, BLOCKED_OWNER: 0 };
  for (const row of rows) {
    const id = cell(row, 'id');
    if (!id) { errors.push(name + ': row without an id'); continue; }
    if (seen.has(id)) errors.push(name + ': duplicate row for ' + id);
    seen.add(id);
    if (!brief.has(id)) errors.push(name + ': ' + id + ' is not a BRIEF.md [ID]');
    const status = cell(row, 'status');
    if (!(status in statuses)) errors.push(id + ': invalid status "' + status + '"');
    else statuses[status] = (statuses[status] ?? 0) + 1;
    const registryStatus = requirementStatus.get(id);
    if (registryStatus && registryStatus !== status) errors.push(id + ': traceability status ' + status + ' does not match requirements.yml status ' + registryStatus);
    const split = (value: string): string[] => value.split(';').map((entry) => entry.trim()).filter((entry) => entry.length > 0);
    const implementing = split(cell(row, 'implementing_files'));
    if (implementing.length === 0) errors.push(id + ': no implementing files');
    const tests = split(cell(row, 'tests'));
    if (tests.length === 0) errors.push(id + ': no test or documented verifier');
    for (const entry of [...new Set([...implementing, ...tests])]) {
      if (!repoRelative(entry)) errors.push(id + ': path ' + entry + ' is not repository-relative');
      else if (!fileExists(entry)) errors.push(id + ': path ' + entry + ' does not exist');
    }
    const evidence = cell(row, 'evidence');
    if (evidence) {
      if (!repoRelative(evidence)) errors.push(id + ': evidence path ' + evidence + ' is not repository-relative');
      else if (!fileExists(evidence)) errors.push(id + ': evidence ' + evidence + ' does not exist');
      else if (fs.statSync(path.join(ROOT, evidence)).size === 0) errors.push(id + ': evidence ' + evidence + ' is empty');
    }
    const source = cell(row, 'evidence_source');
    if (!EVIDENCE_SOURCES.includes(source)) warnings.push(id + ': unknown evidence_source "' + source + '"');
    if (source === 'verifier' || source === 'none') weak.push(id);
  }
  const missing = [...brief].filter((id) => !seen.has(id)).sort();
  for (const id of missing) errors.push(name + ': BRIEF.md id ' + id + ' has no traceability row');
  if (weak.length > 0) {
    const label = weak.slice(0, 12).join(', ') + (weak.length > 12 ? ', ...' : '');
    if (STRICT) for (const id of weak) errors.push(name + ': ' + id + ' has no source evidence (evidence_source verifier/none); tag the implementing file');
    else warnings.push(name + ': ' + weak.length + ' row(s) fall back to the verifier with no source file (' + label + '); strict mode fails these');
  }
  console.log('audit:check - ' + name + ': ' + seen.size + ' rows, ' + (brief.size - missing.length) + '/' + brief.size + ' BRIEF.md ids (PASS ' + statuses.PASS + ', TODO ' + statuses.TODO + ', FAIL ' + statuses.FAIL + ', BLOCKED_OWNER ' + statuses.BLOCKED_OWNER + '; verifier-only ' + weak.length + ')');
}

function checkFindings(): void {
  const name = 'AUDIT_FINDINGS.yml';
  const file = path.join(ROOT, name);
  const shape = 'a YAML register with "findings:" as a list of { id: FND-nnn, title, severity: S0..S4, type: ' + FINDING_TYPES.join('|') + ', status: OPEN|FIXED|VERIFIED|WONTFIX-WITH-JUSTIFICATION, location, requirements, fix_commit, regression_test, verified_at }';
  if (!fs.existsSync(file)) {
    console.log('audit:check - ' + name + ': MISSING');
    errors.push(name + ' is missing. Expected ' + shape);
    return;
  }
  let register: { findings?: Finding[] } | null;
  try { register = parseYaml(fs.readFileSync(file, 'utf8')) as { findings?: Finding[] } | null; }
  catch (error) { errors.push(name + ' is not valid YAML: ' + String(error)); return; }
  const findings = register?.findings;
  if (!Array.isArray(findings)) {
    errors.push(name + ' has no "findings:" list (use "findings: []" when the register is empty). Expected ' + shape);
    return;
  }
  const seen = new Set<string>();
  const bySeverity: Record<string, number> = { S0: 0, S1: 0, S2: 0, S3: 0, S4: 0 };
  let unverified = 0;
  for (const finding of findings) {
    if (!finding || typeof finding.id !== 'string' || finding.id.trim().length === 0) {
      errors.push(name + ': finding without a string id');
      continue;
    }
    const id = finding.id.trim();
    if (seen.has(id)) errors.push(name + ': duplicate finding ' + id);
    seen.add(id);
    if (!/^FND-\d{3,}$/.test(id)) errors.push(id + ': id does not match FND-nnn');
    if (typeof finding.title !== 'string' || finding.title.trim().length === 0) errors.push(id + ': missing title');
    if (!SEVERITIES.includes(finding.severity)) errors.push(id + ': invalid severity "' + String(finding.severity) + '" (expected S0..S4)');
    if (!FINDING_TYPES.includes(finding.type)) errors.push(id + ': invalid type "' + String(finding.type) + '"');
    if (!FINDING_STATUSES.includes(finding.status)) errors.push(id + ': invalid status "' + String(finding.status) + '"');
    if (SEVERITIES.includes(finding.severity)) bySeverity[finding.severity] = (bySeverity[finding.severity] ?? 0) + 1;
    const open = finding.status === 'OPEN' || finding.status === 'FIXED';
    if (open && ['S0', 'S1', 'S2', 'S3'].includes(finding.severity)) {
      unverified += 1;
      errors.push(id + ': unverified ' + finding.severity + ' finding (status ' + finding.status + '); AUD-EXT-2 allows no unverified S0-S3 at release');
    }
    if (finding.status === 'WONTFIX-WITH-JUSTIFICATION') {
      if (finding.severity !== 'S4') errors.push(id + ': WONTFIX is only allowed for S4 findings, not ' + String(finding.severity));
      if (typeof finding.justification !== 'string' || finding.justification.trim().length === 0) errors.push(id + ': WONTFIX without a written justification');
    }
    if (finding.status === 'VERIFIED') {
      if (typeof finding.fix_commit !== 'string' || finding.fix_commit.trim().length === 0) errors.push(id + ': VERIFIED without fix_commit');
      if (typeof finding.regression_test !== 'string' || finding.regression_test.trim().length === 0) errors.push(id + ': VERIFIED without regression_test');
      else if (!fileExists(finding.regression_test)) errors.push(id + ': regression_test ' + finding.regression_test + ' does not exist');
      if (typeof finding.verified_at !== 'string' || finding.verified_at.trim().length === 0) errors.push(id + ': VERIFIED without verified_at');
    }
  }
  console.log('audit:check - ' + name + ': ' + seen.size + ' findings (S0 ' + bySeverity.S0 + ', S1 ' + bySeverity.S1 + ', S2 ' + bySeverity.S2 + ', S3 ' + bySeverity.S3 + ', S4 ' + bySeverity.S4 + '; unverified S0-S3 ' + unverified + ')');
}

function main(): void {
  const ids = auditIds();
  const brief = briefIds();
  checkAuditRequirements(ids);
  checkTraceability(brief);
  checkFindings();
  for (const warning of warnings) console.log('warning: ' + warning);
  if (errors.length > 0) {
    console.error('');
    console.error('audit:check FAIL - ' + errors.length + ' problem(s):');
    for (const error of errors.slice(0, 60)) report(error);
    if (errors.length > 60) report('... and ' + (errors.length - 60) + ' more');
    process.exit(1);
  }
  console.log('audit:check OK');
}

main();

#!/usr/bin/env tsx
/**
 * tools/audit-report.ts - generates AUDIT_REPORT.md from audit-requirements.yml,
 * AUDIT_FINDINGS.yml and AUDIT_STATE.json ([VER-7], [AUD-STT-2], [AUD-STT-1],
 * [AUD-REG-7], [AUD-EXT-7]).
 *
 * Every number in the report is derived from those three registries, requirements.yml
 * and the files under evidence/audit; nothing is assumed. Exit criteria are marked
 * "met", "not met" or "not judged by this generator" - the generator never claims
 * a gate the registries cannot prove. The file is generated: never edit it by hand.
 *
 * AUDIT_ROOT relocates the repository root for the negative-control proofs that run
 * in a temporary directory; production runs never set it.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { parse as parseYaml } from 'yaml';

const ROOT = process.env.AUDIT_ROOT ? path.resolve(process.env.AUDIT_ROOT) : path.resolve(import.meta.dirname, '..');
const TICK = String.fromCharCode(96);
const AUDIT_PHASES = ['A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'A9', 'A10', 'A11', 'A12', 'A13'];
const AUDIT_STATUSES = ['PASS', 'FAIL', 'TODO', 'BLOCKED_OWNER'];
const SEVERITIES = ['S0', 'S1', 'S2', 'S3', 'S4'];
const FINDING_STATUSES = ['OPEN', 'FIXED', 'VERIFIED', 'WONTFIX-WITH-JUSTIFICATION'];
const DLV_DOCS = [
  'feature-inventory.md', 'traceability.csv', 'route-inventory.json', 'input-inventory.md',
  'calculation-examples.md', 'visual-qa-log.md', 'heuristics.md', 'a11y-conformance.md',
  'perf-report.md', 'threat-model.md', 'security-assessment.md', 'seo-report.md',
  'compliance-matrix.md', 'ops-resilience-report.md', 'release-notes.md',
];

interface AuditRequirement { id: string; text: string; phase: string; verifier: string; status: string; evidence?: string; last_run?: string; }
interface Finding {
  id: string; title: string; severity: string; type: string; status: string;
  location?: string; requirements?: string[]; fix_commit?: string; regression_test?: string; verified_at?: string;
  justification?: string;
}
interface BriefRequirement { id: string; status: string; phase: string; }

function fail(message: string): never {
  console.error('audit:report FAIL - ' + message);
  process.exit(1);
}

function fileText(relative: string): string {
  const full = path.join(ROOT, relative);
  if (!fs.existsSync(full)) fail(relative + ' is missing; generate the audit registries before writing the report');
  return fs.readFileSync(full, 'utf8');
}

function git(args: string[]): string {
  if (!fs.existsSync(path.join(ROOT, '.git'))) return '';
  try { return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim(); } catch { return ''; }
}

function cell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

function table(headers: string[], rows: string[][]): string[] {
  const lines = ['| ' + headers.join(' | ') + ' |', '| ' + headers.map(() => '---').join(' | ') + ' |'];
  for (const row of rows) lines.push('| ' + row.map(cell).join(' | ') + ' |');
  return lines;
}

function evidenceCount(): { files: number; newest: string } {
  const root = path.join(ROOT, 'evidence', 'audit');
  if (!fs.existsSync(root)) return { files: 0, newest: '' };
  let files = 0;
  let newest = 0;
  const visit = (dir: string): void => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) visit(full);
      else {
        files += 1;
        const stat = fs.statSync(full);
        if (stat.mtimeMs > newest) newest = stat.mtimeMs;
      }
    }
  };
  visit(root);
  return { files, newest: newest > 0 ? new Date(newest).toISOString() : '' };
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : [];
}

function buildReport(): { text: string; requirements: number; findings: number; passed: number } {
  const registry = parseYaml(fileText('audit-requirements.yml')) as { requirements?: AuditRequirement[] } | null;
  const requirements = registry?.requirements;
  if (!Array.isArray(requirements) || requirements.length === 0) {
    fail('audit-requirements.yml has no "requirements:" list; expected a list of { id, text, phase, verifier, status, evidence, last_run }');
  }
  const findingsRegister = parseYaml(fileText('AUDIT_FINDINGS.yml')) as { findings?: Finding[] } | null;
  const findings = findingsRegister?.findings;
  if (!Array.isArray(findings)) {
    fail('AUDIT_FINDINGS.yml has no "findings:" list; use "findings: []" when the register is empty');
  }
  const state = JSON.parse(fileText('AUDIT_STATE.json')) as Record<string, unknown>;
  const briefRegistry = fs.existsSync(path.join(ROOT, 'requirements.yml'))
    ? (parseYaml(fs.readFileSync(path.join(ROOT, 'requirements.yml'), 'utf8')) as { requirements?: BriefRequirement[] })
    : {};
  const briefRequirements = briefRegistry.requirements ?? [];

  const statusCounts: Record<string, number> = {};
  for (const status of AUDIT_STATUSES) statusCounts[status] = requirements.filter((entry) => entry.status === status).length;
  const passed = statusCounts.PASS ?? 0;
  const failing = requirements.filter((entry) => entry.status !== 'PASS' && entry.status !== 'BLOCKED_OWNER');
  const severityCounts: Record<string, number> = {};
  for (const severity of SEVERITIES) severityCounts[severity] = findings.filter((entry) => entry.severity === severity).length;
  const statusFindings: Record<string, number> = {};
  for (const status of FINDING_STATUSES) statusFindings[status] = findings.filter((entry) => entry.status === status).length;
  const unverified = findings.filter((entry) => (entry.status === 'OPEN' || entry.status === 'FIXED') && ['S0', 'S1', 'S2', 'S3'].includes(entry.severity));
  const briefOpen = briefRequirements.filter((entry) => entry.status !== 'PASS' && entry.status !== 'BLOCKED_OWNER');
  const missingDocs = DLV_DOCS.filter((name) => !fs.existsSync(path.join(ROOT, 'docs', 'audit', name)));
  const evidence = evidenceCount();
  const blockers = stringArray(state.blockers);
  const nextActions = stringArray(state.nextActions);
  const lastRun = state.lastFullRun ?? state.lastRun ?? null;

  const lines: string[] = [];
  lines.push('# Audit Report');
  lines.push('');
  lines.push('Generated by ' + TICK + 'pnpm audit:report' + TICK + ' at ' + new Date().toISOString() + ' - do not edit by hand.');
  lines.push('');
  lines.push('- Audit phase: **' + String(state.phase ?? 'unknown') + '**');
  lines.push('- Current task: ' + String(state.currentTask ?? 'not recorded'));
  lines.push('- Commit: ' + TICK + (git(['rev-parse', 'HEAD']) || '(no commit)') + TICK + (git(['status', '--porcelain']) ? ' (working tree has uncommitted changes)' : ''));
  lines.push('- Audit requirements: ' + requirements.length + ' total - PASS ' + passed + ', FAIL ' + statusCounts.FAIL + ', TODO ' + statusCounts.TODO + ', BLOCKED_OWNER ' + statusCounts.BLOCKED_OWNER);
  lines.push('- Findings: ' + findings.length + ' total - ' + SEVERITIES.map((severity) => severity + ' ' + severityCounts[severity]).join(', ') + '; unverified S0-S3: ' + unverified.length);
  lines.push('- Evidence: ' + evidence.files + ' file(s) under ' + TICK + 'evidence/audit' + TICK + (evidence.newest ? ', newest ' + evidence.newest : ''));
  lines.push('');

  lines.push('## Audit requirements by phase');
  lines.push('');
  const phaseRows: string[][] = [];
  for (const phase of AUDIT_PHASES) {
    const rows = requirements.filter((entry) => entry.phase === phase);
    if (rows.length === 0) continue;
    const count = (status: string): string => String(rows.filter((entry) => entry.status === status).length);
    phaseRows.push([phase, String(rows.length), count('PASS'), count('FAIL'), count('TODO'), count('BLOCKED_OWNER')]);
  }
  const unphased = requirements.filter((entry) => !AUDIT_PHASES.includes(entry.phase));
  if (unphased.length > 0) {
    const count = (status: string): string => String(unphased.filter((entry) => entry.status === status).length);
    phaseRows.push(['unassigned', String(unphased.length), count('PASS'), count('FAIL'), count('TODO'), count('BLOCKED_OWNER')]);
  }
  lines.push(...table(['Phase', 'Total', 'PASS', 'FAIL', 'TODO', 'BLOCKED_OWNER'], phaseRows));
  lines.push('');

  lines.push('## Requirements not yet closed');
  lines.push('');
  if (failing.length === 0) lines.push('_Every audit requirement is PASS or BLOCKED_OWNER._');
  else {
    lines.push(...table(['ID', 'Phase', 'Status', 'Verifier', 'Evidence', 'Last run'], failing.map((entry) => [
      entry.id, entry.phase, entry.status, TICK + entry.verifier + TICK, TICK + (entry.evidence ?? '') + TICK, entry.last_run ?? '',
    ])));
  }
  lines.push('');

  lines.push('## Findings by severity and status');
  lines.push('');
  const findingRows = SEVERITIES.map((severity) => [
    severity,
    String(severityCounts[severity]),
    ...FINDING_STATUSES.map((status) => String(findings.filter((entry) => entry.severity === severity && entry.status === status).length)),
  ]);
  lines.push(...table(['Severity', 'Total', ...FINDING_STATUSES], findingRows));
  lines.push('');
  if (findings.length === 0) {
    lines.push('_No findings are recorded._');
  } else {
    const open = findings.filter((entry) => entry.status === 'OPEN' || entry.status === 'FIXED');
    lines.push('### Open and unverified findings');
    lines.push('');
    if (open.length === 0) lines.push('_None._');
    else {
      lines.push(...table(['ID', 'Severity', 'Type', 'Status', 'Title', 'Location'], open.map((entry) => [
        entry.id, entry.severity, entry.type, entry.status, entry.title, entry.location ?? '',
      ])));
      const verifiedFindings = findings.filter((entry) => entry.status === 'VERIFIED');
      if (verifiedFindings.length > 0) {
        lines.push('');
        lines.push('### Verified fixes');
        lines.push('');
        lines.push(...table(['ID', 'Severity', 'Fix commit', 'Regression test', 'Verified at'], verifiedFindings.map((entry) => [
          entry.id, entry.severity, TICK + (entry.fix_commit ?? '') + TICK, TICK + (entry.regression_test ?? '') + TICK, entry.verified_at ?? '',
        ])));
      }
      const wontfix = findings.filter((entry) => entry.status === 'WONTFIX-WITH-JUSTIFICATION');
      if (wontfix.length > 0) {
        lines.push('');
        lines.push('### Documented WONTFIX (S4 only)');
        lines.push('');
        for (const entry of wontfix) lines.push('- **' + entry.id + '** (' + entry.severity + ') - ' + entry.title + ': ' + (entry.justification ?? 'no justification recorded'));
      }
    }
  }
  lines.push('');

  lines.push('## Exit criteria');
  lines.push('');
  const ext1 = failing.length === 0;
  const ext2 = unverified.length === 0;
  const ext3 = typeof lastRun === 'object' && lastRun !== null && (lastRun as Record<string, unknown>).status === 'PASS' && (lastRun as Record<string, unknown>).consecutiveCleanRuns === 3;
  const ext6 = briefOpen.length === 0;
  const ext7 = missingDocs.length === 0;
  const criterionRows: string[][] = [
    ['AUD-EXT-1', 'Every audit requirement PASS or BLOCKED_OWNER', ext1 ? 'met' : 'not met (' + failing.length + ' open)', 'audit-requirements.yml'],
    ['AUD-EXT-2', 'No unverified S0-S3 finding', ext2 ? 'met' : 'not met (' + unverified.length + ' unverified)', 'AUDIT_FINDINGS.yml'],
    ['AUD-EXT-3', 'Three consecutive identical clean-checkout full runs', ext3 ? 'met' : 'not judged by this generator - see AUDIT_STATE.json lastFullRun', 'AUDIT_STATE.json'],
    ['AUD-EXT-4', 'Coverage, mutation, accessibility, performance, security and compliance thresholds', 'not judged by this generator - see evidence/audit', 'evidence/audit'],
    ['AUD-EXT-5', 'No secrets; dependency scans clean; licence audit clean', 'not judged by this generator - see evidence/audit', 'evidence/audit'],
    ['AUD-EXT-6', 'All BRIEF requirements still PASS or BLOCKED_OWNER', ext6 ? 'met' : 'not met (' + briefOpen.length + ' open)', 'requirements.yml'],
    ['AUD-EXT-7', 'Audit report and docs/audit deliverables current', ext7 ? 'met' : 'not met (' + missingDocs.length + ' missing)', 'docs/audit'],
  ];
  lines.push(...table(['Criterion', 'Requirement', 'Status', 'Source'], criterionRows));
  lines.push('');
  if (missingDocs.length > 0) {
    lines.push('Missing docs/audit deliverables: ' + missingDocs.join(', ') + '.');
    lines.push('');
  }

  lines.push('## Blocked on owner');
  lines.push('');
  const blocked = requirements.filter((entry) => entry.status === 'BLOCKED_OWNER');
  if (blocked.length === 0) lines.push('_None._');
  else for (const entry of blocked) lines.push('- **' + entry.id + '** - ' + entry.text + ' (evidence: ' + TICK + (entry.evidence ?? '') + TICK + ')');
  lines.push('');

  lines.push('## Audit state');
  lines.push('');
  lines.push('- Phase: ' + String(state.phase ?? 'unknown'));
  lines.push('- Current task: ' + String(state.currentTask ?? 'not recorded'));
  lines.push('- Next actions: ' + (nextActions.length > 0 ? nextActions.map((action) => action.replace(/\|/g, '/')).join('; ') : 'none recorded'));
  lines.push('- Last full run: ' + (lastRun === null ? 'not recorded' : JSON.stringify(lastRun).replace(/\|/g, '/')));
  lines.push('- Blockers: ' + (blockers.length > 0 ? blockers.map((blocker) => blocker.replace(/\|/g, '/')).join('; ') : 'none'));
  lines.push('');
  lines.push('## Evidence index');
  lines.push('');
  lines.push('- ' + evidence.files + ' file(s) under ' + TICK + 'evidence/audit' + TICK + (evidence.newest ? ', newest timestamp ' + evidence.newest : '') + '.');
  lines.push('- This report is regenerated by ' + TICK + 'pnpm audit:report' + TICK + '; raw logs, screenshots and scan output live under ' + TICK + 'evidence/audit' + TICK + ', not in this file.');
  lines.push('');

  return { text: lines.join('\n') + '\n', requirements: requirements.length, findings: findings.length, passed };
}

function main(): void {
  for (const argument of process.argv.slice(2)) fail('unknown argument "' + argument + '" (this generator takes no arguments)');
  const report = buildReport();
  const out = path.join(ROOT, 'AUDIT_REPORT.md');
  fs.writeFileSync(out, report.text, 'utf8');
  console.log('audit:report - wrote AUDIT_REPORT.md (' + report.requirements + ' audit requirements, PASS ' + report.passed + ', ' + report.findings + ' findings)');
}

main();

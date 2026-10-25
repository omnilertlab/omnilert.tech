/**
 * Playwright JSON-report parsing for the browser gate ([VER-2]).
 *
 * This module exists because the gate used to derive its summary by regex-matching
 * Playwright's human-readable console output. When a suite died before printing a
 * summary - a missing build, a crashed webServer - the regex matched nothing, the
 * counts defaulted to zero, and the operator saw "passed=0 failed=0" next to a
 * non-zero exit: a green-looking header over a red run. The counts now come from
 * the JSON report the reporter is contracted to write, and `summarizeSuite` refuses
 * to describe a non-zero exit as anything but a failure regardless of what the
 * report does or does not contain.
 */
import fs from 'node:fs';

export interface PlaywrightStats {
  expected?: number;
  unexpected?: number;
  flaky?: number;
  skipped?: number;
}

export interface PlaywrightTest {
  title?: string;
  status?: string;
  results?: Array<{ status?: string }>;
}

export interface PlaywrightSuiteNode {
  title?: string;
  file?: string;
  suites?: PlaywrightSuiteNode[];
  specs?: Array<{ title?: string; tests?: PlaywrightTest[]; ok?: boolean }>;
}

export interface PlaywrightReport {
  stats?: PlaywrightStats;
  suites?: PlaywrightSuiteNode[];
  errors?: unknown[];
}

export interface ParsedReport {
  /** Tests Playwright recorded as passing. */
  passed: number;
  /** Tests Playwright recorded as failing. */
  failed: number;
  /** Per-test identities for the failures, most specific path available. */
  failingSpecs: string[];
  /** True when no report file existed, so the counts carry no information. */
  missing: boolean;
}

export interface SuiteVerdict extends ParsedReport {
  /** Non-zero exit code from the suite process, or null when it could not run. */
  exitCode: number | null;
  /** Final verdict: a suite is only PASS when it exited 0 and recorded no failures. */
  ok: boolean;
  /** Human-readable reason when `ok` is false. */
  reason: string;
}

/** Walk the suite tree collecting every spec Playwright marked `ok: false`. */
export function collectFailingSpecs(node: PlaywrightSuiteNode, failures: string[]): void {
  if (node.specs) {
    for (const spec of node.specs) {
      if (spec.ok === false) {
        const file = node.file ? node.file + ' > ' : '';
        failures.push(file + (spec.title ?? 'unnamed spec'));
      }
    }
  }
  if (node.suites) {
    for (const child of node.suites) collectFailingSpecs(child, failures);
  }
}

/** Parse a Playwright JSON report from disk. A missing file is reported, not hidden. */
export function parseReportFile(reportPath: string): ParsedReport {
  if (!fs.existsSync(reportPath)) {
    return { passed: 0, failed: 0, failingSpecs: [], missing: true };
  }
  let raw: string;
  try {
    raw = fs.readFileSync(reportPath, 'utf8');
  } catch {
    return { passed: 0, failed: 0, failingSpecs: [], missing: true };
  }
  return parseReportText(raw);
}

/** Parse Playwright JSON report text. Malformed JSON is reported, never swallowed into zeros. */
export function parseReportText(raw: string): ParsedReport {
  let data: PlaywrightReport;
  try {
    data = JSON.parse(raw) as PlaywrightReport;
  } catch {
    return { passed: 0, failed: 0, failingSpecs: [], missing: true };
  }
  const passed = data.stats?.expected ?? 0;
  const failed = data.stats?.unexpected ?? 0;
  const failingSpecs: string[] = [];
  if (data.suites) {
    for (const suite of data.suites) collectFailingSpecs(suite, failingSpecs);
  }
  return { passed, failed, failingSpecs, missing: false };
}

/**
 * Decide a suite's verdict. The exit code is authoritative: a non-zero exit can
 * never be summarised as a pass, and when the report recorded no failure the
 * verdict still reports at least one failure so the counts cannot read as green.
 */
export function summarizeSuite(report: ParsedReport, exitCode: number | null): SuiteVerdict {
  if (exitCode === null) {
    return {
      ...report,
      exitCode,
      ok: false,
      reason: 'suite process did not start',
    };
  }
  if (exitCode !== 0) {
    // Trust the exit code over the report: a run that died before writing (or
    // before finishing) its report must still count as a failure.
    const failed = report.failed > 0 ? report.failed : Math.max(1, report.failed);
    let reason = 'suite exited ' + String(exitCode);
    if (report.missing) reason += ' and wrote no report';
    else if (report.failed === 0) reason += ' but the report recorded no failing test';
    return { ...report, failed, exitCode, ok: false, reason };
  }
  if (report.failed > 0) {
    return {
      ...report,
      exitCode,
      ok: false,
      reason: 'suite exited 0 but recorded ' + String(report.failed) + ' failing test(s)',
    };
  }
  return { ...report, exitCode, ok: true, reason: 'ok' };
}

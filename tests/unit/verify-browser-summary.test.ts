import { describe, expect, it } from 'vitest';
import {
  collectFailingSpecs,
  parseReportText,
  summarizeSuite,
  type PlaywrightReport,
  type PlaywrightSuiteNode,
} from '../../tools/lib/playwright-report';

/**
 * These tests exist because of a real gate failure: verify:browser once printed
 * `passed=0 failed=0` above a non-zero exit. The regex that produced those numbers
 * matched Playwright's console summary, which a crashed webServer never printed.
 * The rules below are the ones that make that impossible to repeat.
 */

function report(stats: PlaywrightReport['stats'], suites: PlaywrightSuiteNode[] = []): string {
  return JSON.stringify({ stats, suites });
}

describe('verify-browser summary parsing', () => {
  it('reads passing and failing counts from the report stats', () => {
    const parsed = parseReportText(report({ expected: 172, unexpected: 0, flaky: 0, skipped: 0 }));
    expect(parsed.passed).toBe(172);
    expect(parsed.failed).toBe(0);
    expect(parsed.missing).toBe(false);
  });

  it('collects the identity of every failing spec from the suite tree', () => {
    const text = report({ expected: 1, unexpected: 2 }, [
      {
        title: 'root',
        file: 'tests/e2e/p7-surfaces.spec.ts',
        suites: [
          {
            title: 'PUB-12',
            file: 'tests/e2e/p7-surfaces.spec.ts',
            specs: [
              { title: 'ranks projects', ok: false },
              { title: 'no-JS fallback', ok: true },
            ],
          },
        ],
        specs: [{ title: 'top level failure', ok: false }],
      },
    ]);
    const parsed = parseReportText(text);
    expect(parsed.failed).toBe(2);
    expect(parsed.failingSpecs).toEqual([
      'tests/e2e/p7-surfaces.spec.ts > top level failure',
      'tests/e2e/p7-surfaces.spec.ts > ranks projects',
    ]);
  });

  describe('a non-zero exit is never a pass', () => {
    it('reports a failure when the suite died before writing a report', () => {
      // This is the original bug: no report on disk, exit 1, and the summary read
      // "passed=0 failed=0". It must now be a failure with at least one failure.
      const parsed = parseReportText('');
      const missing = { ...parsed, missing: true };
      const verdict = summarizeSuite(missing, 1);
      expect(verdict.ok).toBe(false);
      expect(verdict.failed).toBeGreaterThanOrEqual(1);
      expect(verdict.reason).toContain('wrote no report');
    });

    it('reports a failure when the report exists but recorded no failing test', () => {
      const parsed = parseReportText(report({ expected: 0, unexpected: 0 }));
      const verdict = summarizeSuite(parsed, 1);
      expect(verdict.ok).toBe(false);
      expect(verdict.failed).toBeGreaterThanOrEqual(1);
      expect(verdict.reason).toContain('recorded no failing test');
    });

    it('treats a suite that never started as a failure', () => {
      const verdict = summarizeSuite(parseReportText(''), null);
      expect(verdict.ok).toBe(false);
      expect(verdict.reason).toContain('did not start');
    });

    it('does not call zero pass zero fail a green run on a non-zero exit', () => {
      const verdict = summarizeSuite(parseReportText(report({ expected: 0, unexpected: 0 })), 1);
      const passesAsGreen = verdict.ok && verdict.passed === 0 && verdict.failed === 0;
      expect(passesAsGreen).toBe(false);
    });
  });

  it('fails a suite that exited 0 but recorded a failing test', () => {
    const parsed = parseReportText(report({ expected: 10, unexpected: 1 }));
    const verdict = summarizeSuite(parsed, 0);
    expect(verdict.ok).toBe(false);
    expect(verdict.reason).toContain('exited 0 but recorded 1 failing');
  });

  it('passes only when the exit code is 0 and no test failed', () => {
    const verdict = summarizeSuite(parseReportText(report({ expected: 172, unexpected: 0 })), 0);
    expect(verdict.ok).toBe(true);
    expect(verdict.passed).toBe(172);
    expect(verdict.failed).toBe(0);
  });

  it('reports malformed JSON as a missing report rather than crashing', () => {
    const parsed = parseReportText('{not json');
    expect(parsed.missing).toBe(true);
    expect(summarizeSuite(parsed, 1).ok).toBe(false);
  });

  it('walks nested suites without recursion limits on realistic depth', () => {
    const seen: string[] = [];
    let node: PlaywrightSuiteNode = { title: 'leaf', file: 'a.spec.ts', specs: [{ title: 'deep', ok: false }] };
    for (let i = 0; i < 20; i++) node = { title: 'level' + i, suites: [node] };
    collectFailingSpecs(node, seen);
    expect(seen).toEqual(['a.spec.ts > deep']);
  });
});
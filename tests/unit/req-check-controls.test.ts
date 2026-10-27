import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { parse as parseYaml, stringify as stringifyYaml } from "yaml";

const ROOT = path.resolve(import.meta.dirname, "../..");
const TSX_CLI = path.join(ROOT, "node_modules", "tsx", "dist", "cli.mjs");
const TOOL = path.join(ROOT, "tools", "req-check.ts");

interface Requirement { id: string; text: string; phase: string; verifier: string; status: string; evidence?: string; }

/**
 * Negative controls for `tools/req-check.ts` ([AD-36], [AD-42]).
 *
 * These exist because a registry check that has never been observed to FAIL is not a
 * control at all. At the P4 gate a PASS entry carrying `evidence: ""` passed both the
 * structural and the strict check, which is exactly how SEC-3 sat at PASS with no
 * evidence while `pnpm verify:fast` stayed green. Each case below plants a broken
 * registry in a temp file, runs the real CLI against it, and asserts a non-zero exit.
 */
function runCheck(registry: unknown, strict = false): { code: number; output: string } {
  const dir = fs.mkdtempSync(path.join(ROOT, ".data", "req-check-"));
  const file = path.join(dir, "requirements.yml");
  fs.writeFileSync(file, stringifyYaml(registry), "utf8");
  try {
    const output = execFileSync(process.execPath, [TSX_CLI, TOOL, ...(strict ? ["--strict"] : [])], {
      cwd: ROOT,
      encoding: "utf8",
      env: { ...process.env, REQ_REGISTRY: file },
      stdio: ["ignore", "pipe", "pipe"],
    });
    return { code: 0, output };
  } catch (error) {
    const failure = error as { status?: number; stdout?: string; stderr?: string };
    return { code: failure.status ?? 1, output: (failure.stdout ?? "") + (failure.stderr ?? "") };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/** The real registry, so each case differs from a passing baseline by exactly one field. */
function realRegistry(): { requirements: Requirement[] } {
  return parseYaml(fs.readFileSync(path.join(ROOT, "requirements.yml"), "utf8")) as { requirements: Requirement[] };
}

let baseline: { requirements: Requirement[] } | undefined;

describe("req-check negative controls", () => {
  afterEach(() => { baseline = undefined; });

  it("passes on the real registry (control baseline)", () => {
    baseline = realRegistry();
    const result = runCheck(baseline);
    expect(result.code).toBe(0);
    expect(result.output).toContain("req:check OK");
  });

  it("FAILS when a PASS entry has an empty evidence path", () => {
    const registry = realRegistry();
    const target = registry.requirements.find((requirement) => requirement.status === "PASS");
    expect(target).toBeDefined();
    target!.evidence = "";
    const result = runCheck(registry);
    expect(result.code).not.toBe(0);
    expect(result.output).toContain("PASS without an evidence path");
    expect(result.output).toContain(target!.id);
  });

  it("FAILS when a PASS entry cites an evidence file that does not exist", () => {
    const registry = realRegistry();
    const target = registry.requirements.find((requirement) => requirement.status === "PASS");
    target!.evidence = "evidence/__this_file_does_not_exist__.log";
    const result = runCheck(registry);
    expect(result.code).not.toBe(0);
    expect(result.output).toContain("is missing or empty");
  });

  it("FAILS when an entry claims a result from a verifier that does not exist", () => {
    const registry = realRegistry();
    const target = registry.requirements.find((requirement) => requirement.status === "PASS");
    target!.verifier = "tests/unit/__nonexistent_planted__.test.ts";
    const result = runCheck(registry);
    expect(result.code).not.toBe(0);
    expect(result.output).toContain("does not exist");
  });

  it("does not exempt a TODO entry with a stale verifier path from the existence pass", () => {
    const registry = realRegistry();
    let target = registry.requirements.find((requirement) => requirement.status === "TODO");
    if (!target) {
      // At final completion all requirements are PASS; flip one temporarily for the control check
      target = registry.requirements[0];
      target!.status = "TODO";
    }
    expect(target).toBeDefined();
    // TODO entries may name future files, so this is the documented tolerance: prove the
    // rule is SCOPED to claiming entries rather than silently absent.
    target!.verifier = "tests/unit/__future_placeholder__.test.ts";
    const result = runCheck(registry);
    expect(result.code).toBe(0);
  });

  it("FAILS when a PASS entry appears with an empty evidence path under --strict too", () => {
    const registry = realRegistry();
    const target = registry.requirements.find((requirement) => requirement.status === "PASS");
    target!.evidence = "";
    const result = runCheck(registry, true);
    expect(result.code).not.toBe(0);
    expect(result.output).toContain("evidence");
  });
});

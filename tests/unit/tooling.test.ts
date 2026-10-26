import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parse as parseYaml } from "yaml";

const ROOT = path.resolve(import.meta.dirname, "../..");

interface Requirement { id: string; phase: string; status: string; verifier: string; }

describe("requirements registry", () => {
  const registry = parseYaml(fs.readFileSync(path.join(ROOT, "requirements.yml"), "utf8")) as { requirements: Requirement[] };
  const requirements = registry.requirements;

  it("transcribes every BRIEF.md id token", () => {
    const brief = fs.readFileSync(path.join(ROOT, "brief.md"), "utf8");
    const ids = new Set<string>();
    const re = /\[([A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+)\]/g;
    let match: RegExpExecArray | null;
    while ((match = re.exec(brief))) if (match[1] && match[1] !== "A-Z") ids.add(match[1]);
    const registered = new Set(requirements.map((requirement) => requirement.id));
    expect([...ids].filter((id) => !registered.has(id))).toEqual([]);
  });

  it("uses only valid phases and statuses", () => {
    const phases = new Set(["P0","P1","P2","P3","P4","P5","P6","P7","P8","P9","P10","P11"]);
    const statuses = new Set(["TODO","PASS","FAIL","BLOCKED_OWNER"]);
    for (const requirement of requirements) {
      expect(phases.has(requirement.phase)).toBe(true);
      expect(statuses.has(requirement.status)).toBe(true);
    }
  });

  it("declares STATE.json counts consistently", () => {
    const state = JSON.parse(fs.readFileSync(path.join(ROOT, "STATE.json"), "utf8")) as { counts: Record<string, number> };
    expect(state.counts.todo).toBe(requirements.filter((requirement) => requirement.status === "TODO").length);
    expect(state.counts.pass).toBe(requirements.filter((requirement) => requirement.status === "PASS").length);
  });
});

describe("verification tier wiring", () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")) as { scripts: Record<string, string> };

  it("exposes every script the [VER-3] full chain runs", () => {
    // [VER-3] names the chain in order; each link has to exist as a real script or the
    // tier would silently skip a stage.
    const chain = [
      "verify:fast",
      "build",
      "security:scan",
      "bundle:check",
      "verify:browser",
      "audit:perf",
      "audit:privacy",
      "req:check",
      "hygiene:ps",
    ];
    for (const script of chain) expect(pkg.scripts[script], "missing script " + script).toBeTruthy();
  });

  it("keeps the full tier and its alias on the same entry point", () => {
    // [VER-4] defines `pnpm verify` as an alias for the full tier.
    expect(pkg.scripts["verify:full"]).toContain("verify-full");
    expect(pkg.scripts["verify"]).toBe(pkg.scripts["verify:full"]);
  });

  it("points every audit script at a tool file that exists", () => {
    const auditScripts = Object.entries(pkg.scripts).filter(([name]) => name.startsWith("audit:"));
    expect(auditScripts.length).toBeGreaterThanOrEqual(6);
    for (const [name, command] of auditScripts) {
      const toolPath = command.split(" ").pop() ?? "";
      expect(fs.existsSync(path.join(ROOT, toolPath)), name + " -> " + toolPath).toBe(true);
    }
  });
});

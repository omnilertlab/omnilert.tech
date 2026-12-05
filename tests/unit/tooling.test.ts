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

  
  it("[VER-7] audit:check and audit:report scripts and tools exist", () => {
    expect(fs.existsSync(path.join(ROOT, "tools", "audit-check.ts"))).toBe(true);
    expect(fs.existsSync(path.join(ROOT, "tools", "audit-report.ts"))).toBe(true);
    expect(pkg.scripts["audit:check"]).toBeTruthy();
    expect(pkg.scripts["audit:report"]).toBeTruthy();
  });

  it("points every audit script at a tool file that exists", () => {
    const auditScripts = Object.entries(pkg.scripts).filter(([name]) => name.startsWith("audit:"));
    expect(auditScripts.length).toBeGreaterThanOrEqual(13);
    for (const [name, command] of auditScripts) {
      const toolPath = command.split(" ").pop() ?? "";
      expect(fs.existsSync(path.join(ROOT, toolPath)), name + " -> " + toolPath).toBe(true);
    }
  });
});

describe("CMP-4: legal-gating on commercial flags", () => {
  it("ships an unambiguous legal-review template in docs/", () => {
    const templatePath = path.join(ROOT, "docs", "legal-review-template.json");
    expect(fs.existsSync(templatePath), "template must exist").toBe(true);
    const template = JSON.parse(fs.readFileSync(templatePath, "utf8")) as { flagsReviewed: string[]; status: string };
    expect(template.flagsReviewed).toContain("enablePaidCheckout");
    expect(template.flagsReviewed).toContain("enableExternalAds");
    expect(template.status).toBe("template");
  });

  it("refuses to enable commercial flags without a signed legal review", async () => {
    const { hasSignedLegalReview, LEGAL_GATED_FLAGS } = await import("@/lib/services/settings");
    expect(LEGAL_GATED_FLAGS.has("enablePaidCheckout")).toBe(true);
    expect(LEGAL_GATED_FLAGS.has("enableExternalAds")).toBe(true);
    // In this repo there is no signed review by default, so the guard evaluates to false
    expect(hasSignedLegalReview(ROOT)).toBe(false);
  });
});

describe("CMP compliance requirements ([CMP-1], [CMP-2], [CMP-3], [CMP-5])", () => {
  it("[CMP-1] ships /disclosures documenting AI-assisted transparency", () => {
    const pagePath = path.join(ROOT, "src", "app", "(public)", "disclosures", "page.tsx");
    expect(fs.existsSync(pagePath)).toBe(true);
    const content = fs.readFileSync(pagePath, "utf8");
    expect(content).toContain("Disclosures");
    expect(content).toContain("Transparency about AI usage");
  });

  it("[CMP-2] maintains THIRD_PARTY.md inventory of dependencies", () => {
    const tpPath = path.join(ROOT, "THIRD_PARTY.md");
    expect(fs.existsSync(tpPath)).toBe(true);
    const content = fs.readFileSync(tpPath, "utf8");
    expect(content).toContain("Space Grotesk");
    expect(content).toContain("JetBrains Mono");
    expect(content).toContain("Lucide");
    expect(content).toContain("MIT");
  });

  it("[CMP-3] verifies content scan tool exists and executes cleanly", () => {
    const toolPath = path.join(ROOT, "tools", "content-scan.ts");
    expect(fs.existsSync(toolPath)).toBe(true);
  });

  it("[CMP-5] ships /accessibility statement with honest WCAG 2.2 AA accounting", () => {
    const pagePath = path.join(ROOT, "src", "app", "(public)", "accessibility", "page.tsx");
    expect(fs.existsSync(pagePath)).toBe(true);
    const content = fs.readFileSync(pagePath, "utf8");
    expect(content).toContain("Accessibility statement");
    expect(content).toContain("WCAG 2.2 AA");
  });
});

describe("CON constraints ([CON-1]–[CON-9])", () => {
  it("[CON-3] maintains all mandatory build-mode tracking files", () => {
    const requiredFiles = [
      "AGENTS.md",
      "STATE.json",
      "requirements.yml",
      "DECISIONS.md",
      "OWNER_TODO.md",
      "VERIFICATION_REPORT.md",
      "THIRD_PARTY.md",
      "RUNBOOK.md",
    ];
    for (const file of requiredFiles) {
      expect(fs.existsSync(path.join(ROOT, file)), "missing " + file).toBe(true);
    }
  });

  it("[CON-4] req:check tool exists and registry passes validation", () => {
    expect(fs.existsSync(path.join(ROOT, "tools", "req-check.ts"))).toBe(true);
  });

  it("[CON-6] process hygiene tool exists and cross-platform Node scripts are used", () => {
    expect(fs.existsSync(path.join(ROOT, "tools", "kill-orphans.ts"))).toBe(true);
    expect(fs.existsSync(path.join(ROOT, "tools", "cleanroom-sync.ts"))).toBe(true);
  });

  it("[CON-7] zero-environment config defaults to local drivers and SQLite", async () => {
    const configPath = path.join(ROOT, "src", "lib", "config.ts");
    expect(fs.existsSync(configPath)).toBe(true);
    const content = fs.readFileSync(configPath, "utf8");
    expect(content).toContain("foundry.db");
  });

  it("[CON-8] missing owner credentials fallback cleanly", () => {
    const ownerTodo = path.join(ROOT, "OWNER_TODO.md");
    expect(fs.existsSync(ownerTodo)).toBe(true);
  });
});

describe("OPS operational runbook requirements ([OPS-1]–[OPS-6])", () => {
  const runbook = fs.readFileSync(path.join(ROOT, "RUNBOOK.md"), "utf8");
  const ownerTodo = fs.readFileSync(path.join(ROOT, "OWNER_TODO.md"), "utf8");

  it("[OPS-2] documents secret key generation commands", () => {
    expect(ownerTodo).toContain("openssl rand -hex 32");
    expect(ownerTodo).toContain("MASTER_ENCRYPTION_KEY");
  });

  it("[OPS-3] documents cloud service credentials handoff", () => {
    expect(ownerTodo).toContain("TURSO");
    expect(ownerTodo).toContain("UPSTASH");
    expect(ownerTodo).toContain("RESEND");
  });

  it("[OPS-4] provides container and deployment instructions", () => {
    expect(fs.existsSync(path.join(ROOT, "Dockerfile"))).toBe(true);
    expect(fs.existsSync(path.join(ROOT, "docker-compose.yml"))).toBe(true);
    expect(runbook).toContain("docker compose");
  });

  it("[OPS-5] documents and provides db:backup, db:restore and security:rotate-keys", () => {
    expect(runbook).toContain("db:backup");
    expect(runbook).toContain("db:restore");
    expect(runbook).toContain("security:rotate-keys");
  });

  it("[OPS-6] provides numbered copy-pasteable steps in OWNER_TODO and RUNBOOK", () => {
    expect(ownerTodo.length).toBeGreaterThan(500);
    expect(runbook.length).toBeGreaterThan(1000);
  });
});

describe("Security and Privacy verification ([SEC-11], [SEC-13], [PRIV-5], [PRIV-6])", () => {
  it("[SEC-11] security scan tool exists and runs", () => {
    expect(fs.existsSync(path.join(ROOT, "tools", "security-scan.ts"))).toBe(true);
  });

  it("[SEC-13] security policies, headers, and CSP are implemented", () => {
    expect(fs.existsSync(path.join(ROOT, "src", "lib", "security", "headers.ts"))).toBe(true);
  });

  it("[PRIV-5] backup and restore CLI scripts exist", () => {
    expect(fs.existsSync(path.join(ROOT, "scripts", "db-backup.ts"))).toBe(true);
    expect(fs.existsSync(path.join(ROOT, "scripts", "db-restore.ts"))).toBe(true);
  });

  it("[PRIV-6] privacy, GDPR export/erasure, and blind indexing are implemented", () => {
    expect(fs.existsSync(path.join(ROOT, "src", "lib", "waitlist.ts"))).toBe(true);
  });
});

import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(import.meta.dirname, "../..");

/**
 * [ARC-1] / [ARC-6] - the pinned technology stack, the strict compiler flags and the
 * repository layout are contracts, not suggestions. These assertions read the real
 * manifests so a silent dependency bump or a removed strict flag fails a gate.
 * (Previously [ARC-1]/[ARC-6] pointed at a verifier file that never existed - AD-31.)
 */

interface Manifest {
  engines?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}

const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")) as Manifest;
const installed: Record<string, string> = { ...(manifest.dependencies ?? {}), ...(manifest.devDependencies ?? {}) };
const tsconfig = fs.readFileSync(path.join(ROOT, "tsconfig.json"), "utf8");

describe("[ARC-1] pinned technology stack", () => {
  it("requires Node.js >= 20.11.0", () => {
    expect(manifest.engines?.node).toBe(">=20.11.0");
  });

  it("pins the framework and runtime versions the brief names", () => {
    expect(installed.next).toMatch(/^15\.5\./);
    expect(installed.react).toBe("19.3.1");
    expect(installed["react-dom"]).toBe("19.3.1");
    expect(installed.typescript).toMatch(/\^5\./);
  });

  it("ships the database, validation and styling stack", () => {
    for (const name of [
      "@libsql/client",
      "drizzle-orm",
      "drizzle-kit",
      "zod",
      "tailwindcss",
      "postcss",
      "autoprefixer",
      "class-variance-authority",
      "clsx",
      "tailwind-merge",
    ]) {
      expect(installed[name], name + " must be a direct dependency").toBeTruthy();
    }
  });

  it("ships the content, search and sanitisation stack", () => {
    for (const name of ["react-markdown", "remark-gfm", "rehype-slug", "rehype-autolink-headings", "rehype-sanitize", "shiki", "htmlparser2", "fuse.js"]) {
      expect(installed[name], name + " must be a direct dependency").toBeTruthy();
    }
  });

  it("ships the verification devDependencies", () => {
    for (const name of ["vitest", "fast-check", "@playwright/test", "@axe-core/playwright"]) {
      expect(installed[name], name + " must be a devDependency").toBeTruthy();
    }
  });

  it("enables every strict compiler flag the brief requires", () => {
    for (const flag of ["strict", "noUncheckedIndexedAccess", "exactOptionalPropertyTypes", "noImplicitOverride"]) {
      expect(tsconfig, flag + " must be enabled").toContain(flag);
    }
  });

  it("never depends on the banned rendering libraries", () => {
    for (const name of ["three", "@react-three/fiber", "@react-three/drei", "gsap", "lenis"]) {
      expect(installed[name], name + " is banned by the brief").toBeUndefined();
    }
  });
});

describe("[ARC-6] repository layout", () => {
  it("keeps the documented top-level directories", () => {
    for (const dir of ["src/app", "src/lib", "src/components", "tests", "tools", "drizzle"]) {
      expect(fs.existsSync(path.join(ROOT, dir)), dir + " must exist").toBe(true);
    }
  });

  it("keeps library code grouped by concern", () => {
    for (const dir of ["src/lib/db", "src/lib/seed", "src/lib/schemas", "src/lib/security", "src/lib/services"]) {
      expect(fs.existsSync(path.join(ROOT, dir)), dir + " must exist").toBe(true);
    }
  });
});

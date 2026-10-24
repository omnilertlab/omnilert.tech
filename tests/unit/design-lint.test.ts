import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { RULES, lintContent } from "../../tools/design-lint";

const FIXTURES = path.resolve(import.meta.dirname, "../fixtures/design-violations");
const expected = JSON.parse(fs.readFileSync(path.join(FIXTURES, "expected.json"), "utf8")) as Record<string, string>;

describe("design-lint negative controls", () => {
  for (const [file, rule] of Object.entries(expected)) {
    it("catches " + rule + " in " + file, () => {
      const content = fs.readFileSync(path.join(FIXTURES, file), "utf8");
      const violations = lintContent("tests/fixtures/design-violations/" + file, content);
      expect(violations.map((violation) => violation.rule)).toContain(rule);
    });
  }

  it("covers every declared rule with a negative control", () => {
    expect(new Set(Object.values(expected))).toEqual(new Set(RULES));
  });

  it("accepts the compliant fixture", () => {
    const content = fs.readFileSync(path.join(FIXTURES, "compliant.tsx"), "utf8");
    expect(lintContent("tests/fixtures/design-violations/compliant.tsx", content)).toEqual([]);
  });

  it("accepts seed-module hex colours", () => {
    expect(lintContent("src/lib/seed/studio-profile.ts", "export const accent = '#123456';")).toEqual([]);
  });
});

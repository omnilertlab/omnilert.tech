import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();

/**
 * AD-82: the production CSP sets style-src 'self', which blocks inline
 * style="…" attributes and logs one console error per element (PSI Best
 * Practices 92). Stagger values live in data attributes now (globals.css
 * maps data-i to --i); dynamic values go through the CSSOM (see
 * project-subnav.tsx). OpenGraph images render to PNG, never to a document,
 * so their inline styles are exempt.
 */
describe("no inline styles on rendered surfaces", () => {
  it("contains no style props outside OpenGraph images", () => {
    const offenders: string[] = [];
    const scan = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          scan(full);
          continue;
        }
        if (!/\.(tsx?|jsx?)$/.test(entry.name)) continue;
        if (entry.name === "opengraph-image.tsx") continue;
        // Comments may mention style props in prose; strip them so only real
        // code is scanned.
        const text = fs
          .readFileSync(full, "utf8")
          .replace(/\/\*[\s\S]*?\*\//g, "")
          .replace(/(^|\s)\/\/.*$/gm, "$1");
        if (/style=\{\{/.test(text) || / style="[^"]*"/.test(text)) offenders.push(path.relative(root, full));
      }
    };
    scan(path.join(root, "src", "components"));
    scan(path.join(root, "src", "app", "(public)"));
    scan(path.join(root, "src", "app", "(admin)"));
    expect(offenders).toEqual([]);
  });
});

import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const read = (relative: string) => fs.readFileSync(path.join(root, relative), "utf8");

describe("editorial motion system", () => {
  it("does not ship an unused client motion framework", () => {
    const manifest = JSON.parse(read("package.json")) as {
      dependencies: Record<string, string>;
      devDependencies: Record<string, string>;
    };
    expect(manifest.dependencies).not.toHaveProperty("framer-motion");
    expect(manifest.devDependencies).not.toHaveProperty("framer-motion");
    expect(read("src/components/providers.tsx")).not.toContain("MotionProvider");
    expect(fs.existsSync(path.join(root, "src/components/motion/motion-provider.tsx"))).toBe(false);
  });

  it("defines composited editorial motion with a reduced-motion fallback", () => {
    const css = read("src/app/globals.css");
    expect(css).toContain("@keyframes editorial-fade-in");
    expect(css).toContain("@keyframes editorial-view-in");
    expect(css).toContain("@keyframes editorial-dialog-in");
    expect(css).toContain(".project-ledger-row::before");
    expect(css).toContain("transform: scaleY(0)");
    // AD-82: the hover bar sits 2px outside the row so it can never cover text.
    expect(css).toContain("inset: 0 auto 0 -2px");
    // AD-82: route transitions are View Transition keyframes, not a framework.
    expect(css).toContain("::view-transition-new(page)");
    expect(css).toContain("@keyframes vt-page-in");
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
    expect(css).toContain("animation: none !important");
  });
});

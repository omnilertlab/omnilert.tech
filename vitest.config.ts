import { defineConfig } from "vitest/config";

/**
 * Vitest 5 root config.
 *
 * vitest 5 removed vitest.workspace.ts in favour of test.projects, and it resolves
 * coverage options from the ROOT config only - a project's own test.coverage block
 * is ignored. So the coverage policy lives here, next to the project list.
 */
export default defineConfig({
  test: {
    projects: ["./vitest.integration.config.ts", "./vitest.unit.config.ts"],
    // The integration project runs FIRST. Root cause measured during the A11
    // audit: the crash was not the two forks loading the native libsql module
    // simultaneously but the integration worker's addon load overlapping the
    // unit worker's teardown at the project boundary - integration-only runs
    // were 6/6 green while mixed-order runs crashed ~1 in 3, and moving the
    // integration project ahead of the addon-free unit project made five
    // consecutive full verify:fast runs green. (Root-level maxWorkers: 1 was
    // kept as belt-and-braces; it did not fix it alone.)
    maxWorkers: 1,
    coverage: {
      provider: "v8",
      reportsDirectory: "coverage",
      reporter: ["text", "json-summary"],
      include: ["src/lib/**/*.ts", "tools/**/*.ts"],
      exclude: ["src/lib/db/migrations/**", "src/lib/seed/**", "**/*.d.ts"],
    },
  },
});

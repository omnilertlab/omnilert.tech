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
    projects: ["./vitest.unit.config.ts", "./vitest.integration.config.ts"],
    // One worker fork at a time, across projects. The projects run serially
    // internally (each pins its own maxWorkers to 1), so the only parallelism
    // this costs is the overlap between the two projects - and on Windows that
    // overlap was a real defect: both forks loaded the native libsql module at
    // the same moment and the loser died with an access violation (0xC0000005)
    // during startup, taking its whole file queue with it. Verified against the
    // committed evidence: the crash never appears before the vitest 5 migration
    // (git log -S 3221225477 is empty), and it reproduced on back-to-back runs
    // with both forks starting together.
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

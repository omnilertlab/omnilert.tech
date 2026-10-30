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
    coverage: {
      provider: "v8",
      reportsDirectory: "coverage",
      reporter: ["text", "json-summary"],
      include: ["src/lib/**/*.ts", "tools/**/*.ts"],
      exclude: ["src/lib/db/migrations/**", "src/lib/seed/**", "**/*.d.ts"],
    },
  },
});

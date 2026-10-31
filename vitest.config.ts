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
    // The integration project runs FIRST. Earlier theories (simultaneous fork
    // startup, project-boundary overlap) were small-sample illusions; the real
    // story is finding FND-004: the vitest 5 fork worker dies intermittently at
    // native-addon load during module-runner startup, with clean bare-node
    // loads 40/40, so the mitigation lives in tools/verify-fast.ts (a logged,
    // crash-signature-gated single retry). Integration runs first because it is
    // the pool that loads native code at all, and because its 10+ minutes of
    // serial work give the fastest signal about worker health.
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

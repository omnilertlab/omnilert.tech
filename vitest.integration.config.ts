import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Integration project.
 *
 * Every test opens a real SQLite file, applies pragmas and (once per worker)
 * runs the checked-in migrations, then exercises PBKDF2 at 210,000 iterations
 * by design. Those are disk- and CPU-bound, so this project runs its files
 * serially: parallel integration workers contend for the same disk, and the
 * contention - not the code - was what timed hooks out under a loaded box.
 */
export default defineConfig({
  test: {
    name: "integration",
    globals: true,
    environment: "node",
    include: ["tests/integration/**/*.test.ts"],
    exclude: ["tests/e2e/**", "node_modules/**", ".next/**", ".cleanroom/**"],
    testTimeout: 60_000,
    hookTimeout: 30_000,
    fileParallelism: false,
    isolate: false,
    pool: "forks",
    poolOptions: { forks: { singleFork: true } },
    coverage: {
      provider: "v8",
      reportsDirectory: "coverage",
      reporter: ["text", "json-summary"],
      // Two projects write shards into the same reportsDirectory; a fresh directory per
      // run stops the merge step racing a previous run's leftovers.
      clean: false,
      include: ["src/lib/**/*.ts", "tools/**/*.ts"],
      exclude: ["src/lib/db/migrations/**", "src/lib/seed/**", "**/*.d.ts"],
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(dirname, "./src"),
      "server-only": path.resolve(dirname, "./tests/helpers/noop-server-only.ts"),
    },
  },
});

import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const dirname = path.dirname(fileURLToPath(import.meta.url));

const resolve = {
  alias: {
    "@": path.resolve(dirname, "./src"),
    "server-only": path.resolve(dirname, "./tests/helpers/noop-server-only.ts"),
  },
};

const shared = {
  globals: true,
  environment: "node" as const,
  // The layout is honest about cost: creating and seeding a database is the
  // expensive part of an integration test, and on a loaded box that can take
  // well past the 10s default. See DECISIONS.md AD-38 for the measurement.
  hookTimeout: 30_000,
};

/**
 * Unit project.
 *
 * Coverage options live in the root config (vitest 5 resolves coverage from the
 * root config only), and `poolOptions` is gone in vitest 4+: `singleFork` is now
 * `maxWorkers: 1`.
 */
export default defineConfig({
  test: {
    name: "unit",
    ...shared,
    include: ["tests/unit/**/*.test.ts", "tests/helpers/**/*.test.ts"],
    exclude: ["node_modules/**", ".next/**", ".cleanroom/**"],
    testTimeout: 20_000,
    fileParallelism: false,
    isolate: false,
    pool: "forks",
    maxWorkers: 1,
    env: { SHOW_DEMO_CONTENT: "true" },
  },
  resolve,
});

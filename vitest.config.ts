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

const coverage = {
  provider: "v8" as const,
  // Own the temp directory: v8/istanbul writes shards into coverage/.tmp and
  // fails if a concurrent cleanup removed it mid-run.
  reportsDirectory: "coverage",
  reporter: ["text", "json-summary"] as const,
  // Shards are written by worker processes and merged by the main one. On a suite this
  // size the default cleanup races the workers and the run dies with
  // ERR_IPC_CHANNEL_CLOSED, so a fresh directory is created per run instead of reused.
  clean: true,
  include: ["src/lib/**/*.ts", "tools/**/*.ts"],
  exclude: ["src/lib/db/migrations/**", "src/lib/seed/**", "**/*.d.ts"],
};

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
    poolOptions: { forks: { singleFork: true } },
    coverage,
  },
  resolve,
});

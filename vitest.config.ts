import { defineConfig } from "vitest/config";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
  resolve: {
    alias: {
      "@": path.resolve(dirname, "./src"),
      // `server-only` throws when imported outside a React Server Component
      // graph. Vitest has no such boundary, so tests alias it to a stub.
      "server-only": path.resolve(dirname, "./tests/stubs/server-only.ts"),
    },
  },
});

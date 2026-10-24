import { defineWorkspace } from "vitest/config";

/**
 * Two projects: fast unit tests and the disk-bound integration suite.
 *
 * The split exists so integration files never run in parallel with each other
 * (see vitest.integration.config.ts) while unit tests stay quick.
 */
export default defineWorkspace([
  "./vitest.config.ts",
  "./vitest.integration.config.ts",
]);

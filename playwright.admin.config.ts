import { defineConfig, devices } from "@playwright/test";

/**
 * Admin console browser suite ([ADM-1], [SEC-3], [SEC-4]).
 *
 * Runs against a DEVELOPMENT server on purpose: the only passwordless sign-in
 * path is the dev quick-login endpoint, which the product refuses whenever
 * NODE_ENV is production. Serving this suite from `next dev` keeps that
 * production guarantee intact instead of adding an e2e backdoor to it.
 */
const PORT = Number(process.env.E2E_ADMIN_PORT ?? 3211);
const baseURL = process.env.E2E_ADMIN_BASE_URL ?? "http://127.0.0.1:" + PORT;

export default defineConfig({
  // The console suite plus the cross-surface spec the requirements name
  // (tests/e2e/public-and-admin.spec.ts). That file needs the dev quick login,
  // so it belongs to this config, not to the production-build public suite.
  testDir: ".",
  testMatch: ["tests/e2e-admin/**/*.spec.ts", "tests/e2e/public-and-admin.spec.ts"],
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  timeout: 240_000,
  expect: { timeout: 30_000 },
  reporter: [["list"], ["json", { outputFile: "test-results/playwright-admin-report.json" }]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "off",
    colorScheme: "dark",
    reducedMotion: "reduce",
  },
  projects: [{ name: "admin-desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } }],
  webServer: process.env.E2E_ADMIN_BASE_URL
    ? undefined
    : {
        command: "pnpm exec next dev -p " + PORT,
        url: baseURL,
        reuseExistingServer: false,
        timeout: 240_000,
        stdout: "pipe",
        stderr: "pipe",
        env: { CI: "1", ALLOW_DEV_AUTO_LOGIN: "true", NODE_ENV: "development", DATA_DIR: ".data-e2e-admin" },
      },
});

import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 3210);
const baseURL = process.env.E2E_BASE_URL ?? "http://127.0.0.1:" + PORT;

export default defineConfig({
  testDir: "tests/e2e",
  // The cross-surface spec signs into the console through the dev-only login, so
  // it runs under playwright.admin.config.ts instead of this production suite.
  testIgnore: ["**/public-and-admin.spec.ts"],
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"], ["json", { outputFile: "test-results/playwright-report.json" }]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "off",
    colorScheme: "dark",
    reducedMotion: "reduce",
  },
  // [VER-2] the three core viewports run every spec; [P9] the wider audit set
  // (1920x1080, 1280x800, 390x844 and reduced motion) runs the accessibility and
  // responsive spec only, so six viewports are proven without multiplying the
  // slower interaction suites by six.
  projects: [
    {
      name: "mobile-360",
      use: { ...devices["Desktop Chrome"], viewport: { width: 360, height: 740 }, isMobile: false },
    },
    {
      name: "tablet-768",
      use: { ...devices["Desktop Chrome"], viewport: { width: 768, height: 1024 }, isMobile: false },
    },
    {
      name: "desktop-1440",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
    {
      name: "phone-390",
      testMatch: ["**/a11y-and-responsive.spec.ts"],
      use: { ...devices["Pixel 7"], viewport: { width: 390, height: 844 } },
    },
    {
      name: "laptop-1280",
      testMatch: ["**/a11y-and-responsive.spec.ts"],
      use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } },
    },
    {
      name: "wide-1920",
      testMatch: ["**/a11y-and-responsive.spec.ts"],
      use: { ...devices["Desktop Chrome"], viewport: { width: 1920, height: 1080 } },
    },
    {
      name: "reduced-motion",
      testMatch: ["**/a11y-and-responsive.spec.ts"],
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" },
    },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: "pnpm exec next start -p " + PORT,
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 180_000,
        stdout: "pipe",
        stderr: "pipe",
        env: { CI: "1", NODE_ENV: "production", DATA_DIR: ".data-e2e", SHOW_DEMO_CONTENT: "true", APP_BASE_URL: baseURL },
      },
});
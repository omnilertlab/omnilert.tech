import { expect, test } from "@playwright/test";

const PAGES = [
  "/",
  "/projects",
  "/docs",
  "/roadmap",
  "/changelog",
  "/ecosystem",
  "/status",
  "/about",
  "/privacy",
  "/terms",
  "/accessibility",
  "/disclosures",
  "/search",
  "/tools/stack-explorer",
];

test.describe("public pages render", () => {
  for (const path of PAGES) {
    test(`renders ${path}`, async ({ page }) => {
      const response = await page.goto(path, { waitUntil: "domcontentloaded" });
      expect(response?.status(), path).toBe(200);
      const heading = page.locator("h1").first();
      await expect(heading, path).toBeVisible();
      const text = (await heading.textContent())?.trim() ?? "";
      expect(text.length, "h1 should carry real copy on " + path).toBeGreaterThan(3);
      await expect(page.locator("main#main")).toBeVisible();
      await expect(page.locator("header").first()).toBeVisible();
      const hasNav = await page.locator("nav[aria-label=\"Primary\"]").isVisible();
      const hasMenu = await page.getByText("Menu", { exact: true }).first().isVisible();
      expect(hasNav || hasMenu, "navigation affordance should be visible").toBe(true);
    });
  }
});

test("private project is not reachable", async ({ page }) => {
  const response = await page.goto("/projects/quantum-ledger");
  expect(response?.status()).toBe(404);
});

test("unknown project returns 404", async ({ page }) => {
  const response = await page.goto("/projects/not-a-real-project");
  expect(response?.status()).toBe(404);
});

test("agent markdown surfaces negotiate content type", async ({ request }) => {
  for (const path of ["/projects.md", "/changelog.md", "/roadmap.md", "/llms.txt"]) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(200);
    const contentType = response.headers()["content-type"] ?? "";
    expect(contentType, path).toMatch(/text\/(markdown|plain)/);
    expect(response.headers()["x-content-type-options"], path).toBe("nosniff");
  }
});

test("sitemap and robots are generated", async ({ request }) => {
  const sitemap = await request.get("/sitemap.xml");
  expect(sitemap.status()).toBe(200);
  expect(await sitemap.text()).toContain("<urlset");
  const robots = await request.get("/robots.txt");
  expect(robots.status()).toBe(200);
  expect(await robots.text()).toContain("Sitemap:");
});

test("skip link is the first focusable element", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  const focused = await page.evaluate(() => document.activeElement?.textContent?.trim() ?? "");
  expect(focused.toLowerCase()).toContain("skip");
});

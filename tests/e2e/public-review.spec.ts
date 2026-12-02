import { expect, test } from "@playwright/test";

/**
 * Public content review — founder-led redesign contracts.
 *
 * These assertions follow the 2026-11 public shell: the directory reports the
 * live public count, About is the founder page, roadmap badges carry one
 * warning tone per paused item, and the dependency graph lives on /ecosystem.
 */
test.describe("public content review", () => {
  test("reports the live public project count without private-project claims", async ({ page }) => {
    await page.goto("/projects");
    const summary = await page.getByText(/^Showing \d+ projects?$/).innerText();
    const count = Number(/Showing (\d+)/.exec(summary)?.[1]);
    expect(count).toBeGreaterThan(0);
    await expect(page.getByText(/private draft/i)).toHaveCount(0);
    await expect(page.getByRole("link", { name: "CSV" })).toBeVisible();
    await expect(page.getByRole("link", { name: "JSON" })).toBeVisible();
  });

  test("attributes About to the founder with a concise headline", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/about");
    const aboutHeadline = page.getByRole("heading", { level: 1 });
    await expect(aboutHeadline).toHaveText("Mehrshad Hamavandy");
    const box = await aboutHeadline.boundingBox();
    expect(box?.height ?? 9999).toBeLessThan(240);
  });

  test("gives paused roadmap items the warning tone and one status icon", async ({ page }) => {
    await page.goto("/roadmap");
    const badge = page.locator('[class*="text-status-warn"]').filter({ hasText: "paused" }).first();
    await expect(badge).toBeVisible();
    await expect(badge.locator("svg")).toHaveCount(1);
  });

  test("keeps ecosystem graph labels readable on a phone without page overflow", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/ecosystem");
    const graph = page.getByRole("img", { name: "Project dependency graph" });
    const labelSize = await graph.locator("text").first().evaluate((label) => {
      const svg = label instanceof SVGElement ? label.ownerSVGElement : null;
      if (!svg) return 0;
      return Number.parseFloat(getComputedStyle(label).fontSize) * (svg.clientWidth / 720);
    });
    expect(labelSize).toBeGreaterThanOrEqual(12);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });

  test("serves every public division linked from the project directory", async ({ page, request }) => {
    await page.goto("/projects");
    const links = page.locator('a[href^="/projects?division="]');
    const count = await links.count();
    expect(count).toBeGreaterThan(0);
    for (let index = 0; index < count; index += 1) {
      const href = await links.nth(index).getAttribute("href");
      const response = await request.get(href ?? "/");
      expect(response.status(), href ?? "division link").toBeLessThan(400);
    }
  });
});

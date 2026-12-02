import { expect, test } from "@playwright/test";

test.describe("public content review", () => {
  test("describes the portfolio with its live public count and no private-project claim", async ({ page }) => {
    await page.goto("/projects");
    const summary = await page.getByText(/^Showing \d+ projects?$/).innerText();
    const count = Number(/Showing (\d+)/.exec(summary)?.[1]);
    const noun = count === 1 ? "project" : "projects";
    await expect(page.getByText(count + " public " + noun + ", generated from the studio database.", { exact: true })).toBeVisible();
    await expect(page.getByText(/private draft/i)).toHaveCount(0);
  });

  test("uses the concise database-backed studio headline on About", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    const headline = await page.getByRole("heading", { level: 1 }).innerText();
    await page.goto("/about");
    const aboutHeadline = page.getByRole("heading", { level: 1 });
    await expect(aboutHeadline).toHaveText(headline);
    const box = await aboutHeadline.boundingBox();
    expect(box?.height ?? 9999).toBeLessThan(240);
  });

  test("gives paused roadmap items the same warning tone and icon as the homepage", async ({ page }) => {
    await page.goto("/roadmap");
    const paused = page.getByText("paused", { exact: true }).first().locator("..");
    await expect(paused).toBeVisible();
    await expect(paused).toHaveClass(/text-status-warn/);
    await expect(paused.locator("svg")).toHaveCount(1);
  });

  test("keeps ecosystem graph labels readable on a phone without page overflow", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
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

  test("serves every public division linked from the homepage", async ({ page, request }) => {
    await page.goto("/");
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

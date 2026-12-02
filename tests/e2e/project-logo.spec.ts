import { expect, test } from "@playwright/test";

test("homepage and division cards render deterministic local fallback logos", async ({ page }) => {
  const externalImageRequests: string[] = [];
  page.on("request", (request) => {
    if (request.resourceType() !== "image") return;
    const url = new URL(request.url());
    if (url.protocol !== "http:" && url.protocol !== "https:") return;
    if (url.origin !== new URL(page.url()).origin) externalImageRequests.push(request.url());
  });

  const sitemap = await page.request.get("/sitemap.md");
  expect(sitemap.ok()).toBeTruthy();
  const divisionPath = (await sitemap.text()).match(/- (\/division\/[a-z0-9-]+) -/)?.[1];
  expect(divisionPath).toBeDefined();
  if (!divisionPath) throw new Error("No public division route was published in sitemap.md");

  for (const path of ["/", divisionPath]) {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(path);
    const cards = page.locator(".project-card");
    await expect(cards.first()).toBeVisible();
    expect(await cards.count()).toBeGreaterThan(0);

    const logos = cards.locator("img");
    await expect(logos).toHaveCount(await cards.count());
    for (let index = 0; index < await logos.count(); index += 1) {
      const logo = logos.nth(index);
      await expect(logo).toBeVisible();
      await expect(logo).toHaveAttribute("width", "64");
      await expect(logo).toHaveAttribute("height", "64");
      await expect(logo).toHaveAttribute("alt", / logo$/);
      await expect(logo).toHaveAttribute("src", /^data:image\/svg\+xml;base64,/);
      await expect.poll(() => logo.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(64);
    }

    const firstFallback = await logos.first().getAttribute("src");
    await page.reload();
    await expect(cards.first()).toBeVisible();
    await expect(logos.first()).toHaveAttribute("src", firstFallback ?? "");
  }

  for (const path of ["/", divisionPath]) {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(path);
    const cards = page.locator(".project-card");
    await expect(cards.first()).toBeVisible();
    await expect(cards.first().locator(".project-card-telemetry")).toHaveCSS("flex-wrap", "wrap");
  }

  expect(externalImageRequests).toEqual([]);
});

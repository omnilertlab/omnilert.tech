import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const TARGETS = ["/", "/projects", "/docs", "/roadmap", "/changelog", "/privacy", "/accessibility"];

for (const target of TARGETS) {
  test(`axe clean: ${target}`, async ({ page }) => {
    await page.goto(target, { waitUntil: "domcontentloaded" });
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    const serious = results.violations.filter((violation) => violation.impact === "serious" || violation.impact === "critical");
    expect(serious.map((violation) => violation.id + ":" + violation.nodes.length)).toEqual([]);
  });
}

test("keyboard focus is visible on the primary call to action", async ({ page }) => {
  await page.goto("/");
  const link = page.getByRole("link", { name: /explore|projects|portfolio/i }).first();
  await link.focus();
  const outline = await link.evaluate((element) => getComputedStyle(element).outlineStyle);
  expect(outline).not.toBe("none");
});

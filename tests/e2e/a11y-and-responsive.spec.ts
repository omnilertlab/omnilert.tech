import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

/**
 * Responsive, keyboard and axe audit ([P9], [VER-2], [PUB-1], [DSN-1]).
 *
 * Runs on all six viewports (360x740 through 1920x1080) plus a reduced-motion
 * profile. Three properties are asserted everywhere, because they are the ones
 * that silently break as a layout grows: no horizontal overflow, no serious or
 * critical axe violation, and a keyboard path that reaches the content without a
 * mouse.
 */

const PUBLIC_ROUTES = ["/", "/projects", "/projects/mcp-trust-ledger", "/changelog", "/roadmap", "/docs", "/about", "/status"];

test.describe("responsive and accessible public surfaces", () => {
  for (const route of PUBLIC_ROUTES) {
    test(`${route} has no horizontal overflow and no serious axe violation`, async ({ page }) => {
      const response = await page.goto(route, { waitUntil: "domcontentloaded" });
      expect(response?.status(), route + " must render").toBeLessThan(400);

      // A viewport-width overflow is a real defect on a phone: it hides content
      // behind a sideways scroll rather than reflowing it.
      const overflow = await page.evaluate(() => {
        const doc = document.documentElement;
        return { scroll: doc.scrollWidth, client: doc.clientWidth };
      });
      expect(
        overflow.scroll - overflow.client,
        route + " overflows horizontally by " + String(overflow.scroll - overflow.client) + "px",
      ).toBeLessThanOrEqual(1);

      const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
      const serious = results.violations.filter((violation) => violation.impact === "serious" || violation.impact === "critical");
      expect(
        serious.map((violation) => violation.id + " on " + String(violation.nodes.length) + " node(s)"),
        route + " must not have serious or critical axe violations",
      ).toEqual([]);
    });
  }

  test("keyboard-only navigation reaches the main content and the primary nav", async ({ page }) => {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: /skip to content/i });
    await expect(skip).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/#main$/);

    // Every focus stop must be visibly focusable, not just reachable.
    const focusOutline = await page.evaluate(() => {
      const active = document.activeElement as HTMLElement | null;
      if (!active) return "";
      const style = getComputedStyle(active);
      return style.outlineStyle + "|" + style.outlineWidth + "|" + style.boxShadow;
    });
    expect(focusOutline, "the focused element must expose a visible focus indicator").not.toBe("none|0px|none");
  });

  test("the project compare drawer is reachable and operable by keyboard", async ({ page }) => {
    await page.goto("/projects", { waitUntil: "domcontentloaded" });
    const compare = page.getByRole("button", { name: /compare/i }).first();
    await compare.focus();
    await expect(compare).toBeFocused();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  });
});

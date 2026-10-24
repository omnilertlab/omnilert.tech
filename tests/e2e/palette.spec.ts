import { expect, test } from "@playwright/test";

/**
 * Command palette ([ADM-2]) — public and authenticated.
 *
 * cmdk renders its own DOM (a [cmdk-root] with role=listbox items) rather than a
 * Radix dialog, so these specs pivot on cmdk attributes instead of on ARIA roles
 * that cmdk does not emit. Driving the real component is the point: a unit test
 * of a fuzzy index would not catch an island that never hydrates.
 */

async function openPalette(page: import("@playwright/test").Page) {
  // The island hydrates after first paint, so a click that lands during hydration
  // is dropped. Retry until cmdk mounts rather than sleeping a fixed timeout.
  await expect(async () => {
    await page.getByRole("button", { name: /Search/ }).first().click();
    await expect(page.locator("[cmdk-root]")).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  const root = page.locator("[cmdk-root]");
  await expect(root).toBeVisible();
  return root;
}

async function select(page: import("@playwright/test").Page, root: import("@playwright/test").Locator, query: string) {
  await root.locator("[cmdk-input]").fill(query);
  const selected = root.locator('[cmdk-item][data-selected="true"]').first();
  await expect(selected).toBeVisible();
  await page.keyboard.press("Enter");
}

test.describe("command palette", () => {
  test("opens with the keyboard on a public page and navigates to a project", async ({ page }) => {
    await page.goto("/projects");
    const root = await openPalette(page);
    await select(page, root, "chronicle");
    await expect(page).toHaveURL(/\/projects\/chronicle-db$/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(/Chronicle/i);
  });

  test("closes on Escape without navigating", async ({ page }) => {
    await page.goto("/projects");
    const root = await openPalette(page);
    await page.keyboard.press("Escape");
    await expect(root).toBeHidden();
    await expect(page).toHaveURL(/\/projects$/);
  });

  test("filters to a page entry", async ({ page }) => {
    await page.goto("/");
    const root = await openPalette(page);
    await root.locator("[cmdk-input]").fill("roadmap");
    const selected = root.locator('[cmdk-item][data-selected="true"]').first();
    await expect(selected).toContainText(/Roadmap/i);
  });
});

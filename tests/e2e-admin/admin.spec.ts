import { expect, test, type Page } from "@playwright/test";

/**
 * Admin console smoke ([ADM-1], [ADM-2], [ADM-18], [SEC-3], [SEC-4]).
 *
 * Sign-in goes through the real dev quick-login endpoint, which is why these
 * specs run against a development server: it is the only path that mints a
 * session without a human typing a TOTP code. The endpoint is refused in
 * production by policy, so this cannot accidentally become a production test.
 */

const BASE = process.env.E2E_ADMIN_BASE_URL ?? "http://127.0.0.1:" + (process.env.E2E_ADMIN_PORT ?? 3211);

async function signIn(page: Page) {
  const response = await page.request.post(BASE + "/api/auth/dev-login", {
    headers: { "X-Requested-With": "XMLHttpRequest", Origin: BASE },
    data: {},
  });
  expect(response.status(), "dev sign-in must be available in the dev server").toBe(200);
}

test.describe("admin console", () => {
  test("redirects anonymous visitors to the sign-in page", async ({ page }) => {
    const response = await page.goto("/admin");
    expect(response?.status()).toBeLessThan(400);
    await expect(page).toHaveURL(/\/admin\/login/);
    await expect(page.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible();
  });

  test("signs in and renders the overview with navigation", async ({ page }) => {
    await signIn(page);
    await page.goto("/admin");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const nav = page.getByRole("complementary", { name: "Admin navigation" });
    await expect(nav).toBeVisible();
    for (const label of ["Overview", "Projects", "Proposals", "Team", "Settings"]) {
      await expect(nav.getByRole("link", { name: label })).toBeVisible();
    }
  });

  test("every admin surface renders its heading", async ({ page }) => {
    await signIn(page);
    const surfaces: Array<[string, RegExp]> = [
      ["/admin/projects", /Portfolio/i],
      ["/admin/projects/new", /New project/i],
      ["/admin/proposals", /Proposals/i],
      ["/admin/team", /Team/i],
      ["/admin/settings", /Settings/i],
      ["/admin/activity", /Activity/i],
      ["/admin/analytics", /Analytics/i],
      ["/admin/tokens", /API tokens/i],
      ["/admin/webhooks", /Webhooks/i],
      ["/admin/dev-mailbox", /Dev mailbox/i],
      ["/admin/divisions", /Divisions/i],
      ["/admin/media", /Media library/i],
    ];
    for (const [path, pattern] of surfaces) {
      const response = await page.goto(path);
      expect(response?.status(), path + " must render").toBe(200);
      await expect(page.getByRole("heading", { level: 1, name: pattern }), path).toBeVisible();
    }
  });

  test("keyboard shortcut dialog opens and closes", async ({ page }) => {
    await signIn(page);
    await page.goto("/admin");
    await page.keyboard.press("?");
    const dialog = page.getByRole("dialog", { name: "Keyboard shortcuts" });
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  });

  test("project detail lists revisions and refuses an unknown id", async ({ page }) => {
    await signIn(page);
    await page.goto("/admin/projects");
    const detailLink = page.locator('a[href^="/admin/projects/prj_"]').first();
    await expect(detailLink).toBeVisible();
    const href = await detailLink.getAttribute("href");
    expect(href).toBeTruthy();
    await page.goto(href ?? "/admin/projects");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator("#revisions")).toBeVisible();
    const missing = await page.goto("/admin/projects/does-not-exist");
    expect(missing?.status()).toBe(404);
  });

  test("command palette opens with Ctrl+K and jumps to a console surface", async ({ page }) => {
    await signIn(page);
    await page.goto("/admin");
    await page.keyboard.press("Control+K");
    const root = page.locator("[cmdk-root]");
    await expect(root).toBeVisible();
    await root.locator("[cmdk-input]").fill("tokens");
    const selected = root.locator('[cmdk-item][data-selected="true"]').first();
    await expect(selected).toContainText(/tokens/i);
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/admin\/tokens$/);
  });

  test("audit explorer filters, opens a diff and offers exports", async ({ page }) => {
    await signIn(page);
    await page.goto("/admin/activity");
    await expect(page.getByRole("heading", { level: 1, name: /Activity/i })).toBeVisible();
    await expect(page.getByRole("button", { name: "Export CSV" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Export JSON" })).toBeVisible();
    await page.getByLabel("Search", { exact: true }).fill("zzz-no-such-entry");
    await expect(page.getByText(/0 of \d+ entries shown/)).toBeVisible();
    await page.getByLabel("Search", { exact: true }).fill("");
    const firstDiff = page.getByRole("button", { name: "diff" }).first();
    if (await firstDiff.count() > 0) {
      await firstDiff.click();
      const dialog = page.getByRole("dialog");
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole("heading", { name: /Before|After/ }).first()).toBeVisible();
      await page.keyboard.press("Escape");
      await dialog.getByRole("button", { name: "Close" }).click();
      await expect(dialog).toBeHidden();
    }
  });

  // [ADM-6] Regression: a server-action POST is same-origin but cannot carry
  // X-Requested-With, so the CSRF pre-check in middleware used to answer 403 and
  // every console write form failed silently. This test submits a real form and
  // asserts the server answered with a redirect/refresh, not an error page.
  test("a console write form submits successfully", async ({ page }) => {
    await signIn(page);
    await page.goto("/admin/settings");
    const save = page.getByRole("button", { name: /save|update/i }).first();
    await expect(save).toBeVisible();
    await Promise.all([
      page.waitForResponse((response) => response.request().method() === "POST" && response.status() < 400),
      save.click(),
    ]);
    await expect(page.getByText(/something went wrong/i)).toHaveCount(0);
  });

  test("admin pages are not indexable", async ({ page }) => {
    await signIn(page);
    await page.goto("/admin/login");
    await expect(page.locator("meta[name=robots]")).toHaveAttribute("content", /noindex/);
  });
});

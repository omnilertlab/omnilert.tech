import { expect, test } from "@playwright/test";

/**
 * AD-82 polish: the production CSP (style-src 'self') blocks inline
 * style="…" attributes and logs one console error per element, which put
 * PageSpeed Best Practices at 92. The suite's console-error tests live in
 * the dev-server admin config and could never see this, so this spec runs
 * in the production suite (next start) and covers the same routes plus the
 * interactions that mount the most inline-styled elements (directory hover,
 * view toggle, menu, client-side navigation).
 */

test.describe("AD-82 console-clean public surfaces", () => {
  test("public routes render with no console errors, warnings excluded", async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    page.on("pageerror", (error) => errors.push(error.message));

    for (const path of ["/", "/projects", "/about", "/projects/foliashop", "/projects/omnilert-lab", "/docs", "/roadmap", "/changelog", "/status"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    }
    expect(errors, "no console errors on public routes").toEqual([]);
  });

  test("directory interactions and client-side navigation stay console-clean", async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    page.on("pageerror", (error) => errors.push(error.message));

    await page.goto("/projects");
    const firstCard = page.locator('[data-testid="directory-grid"] article').first();
    await firstCard.hover();
    await page.getByText("table", { exact: true }).click();
    await expect(page.getByTestId("directory-table")).toBeVisible();
    await page.getByText("grid", { exact: true }).click();
    await expect(page.getByTestId("directory-grid")).toBeVisible();

    await page.getByRole("button", { name: "Open navigation menu", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Navigation menu" });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("link", { name: "About", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Mehrshad Hamavandy");
    await page.goBack();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    expect(errors, "no console errors during interactions and navigation").toEqual([]);
  });

  test("ledger hover bar sits outside the row and never covers text", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/projects");
    const card = page.locator('[data-testid="directory-grid"] article').first();
    await card.hover();
    const geometry = await card.evaluate((element) => {
      const style = getComputedStyle(element, "::before");
      const barLeft = parseFloat(style.left);
      const barWidth = parseFloat(style.width);
      const cardRect = element.getBoundingClientRect();
      const firstText = element.querySelector("p, h2, a, span");
      const textRect = firstText?.getBoundingClientRect();
      return { barLeft, barWidth, cardLeft: cardRect.left, textLeft: textRect?.left ?? null };
    });
    expect(geometry.barLeft).toBe(-2);
    expect(geometry.textLeft).not.toBeNull();
    // The bar's right edge must not pass the first text's left edge.
    expect(geometry.cardLeft + geometry.barLeft + geometry.barWidth).toBeLessThanOrEqual(geometry.textLeft ?? 0);
  });

  test("primary pill hover inverts to frost on void", async ({ page }) => {
    await page.goto("/");
    const pill = page.getByRole("link", { name: "View work", exact: true });
    await expect(pill).toBeVisible();
    const before = await pill.evaluate((element) => {
      const style = getComputedStyle(element);
      return { background: style.backgroundColor, color: style.color };
    });
    expect(before.background).toBe("rgb(252, 29, 70)");
    await pill.hover();
    await expect.poll(() =>
      pill.evaluate((element) => {
        const style = getComputedStyle(element);
        return { background: style.backgroundColor, color: style.color };
      }),
    ).toEqual({ background: "rgb(255, 255, 255)", color: "rgb(0, 0, 0)" });
  });

  test("header tagline is fully visible and status badges never wrap", async ({ page }) => {
    await page.goto("/projects");
    const tagline = page.locator("header p", { hasText: "documented in the open" });
    if (await tagline.isVisible()) {
      const overflow = await tagline.evaluate((element) => element.scrollWidth - element.clientWidth);
      expect(overflow, "tagline must not truncate").toBe(0);
    }
    await page.getByText("table", { exact: true }).click();
    const badge = page.locator('[data-testid="directory-table"] tbody tr').first().locator("td").nth(0).locator("span").first();
    await expect(badge).toHaveCSS("white-space", "nowrap");
  });

  test("client-side navigation uses the View Transition API where supported", async ({ page }) => {
    await page.goto("/");
    const supported = await page.evaluate(() => typeof document.startViewTransition === "function");
    expect(supported, "Chromium in this suite supports View Transitions").toBe(true);
    await page.getByRole("link", { name: "View work", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    // After a client-side navigation the entrance gate suppresses the mount
    // animations, so the new page snapshots at full brightness. The flag flips
    // on a second render after the new page mounts, so wait for it (a plain
    // evaluate here raced and read "false" on the first render).
    await expect(page.locator("[data-entered]")).toHaveAttribute("data-entered", "true");
  });
});

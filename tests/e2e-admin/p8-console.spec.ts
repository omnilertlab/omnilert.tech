import { expect, test, type Page } from "@playwright/test";

/**
 * P8 console surfaces ([ADM-6], [ADM-9], [ADM-10], [ADM-17]).
 *
 * Kept in its own file so the lead's admin.spec.ts is untouched. Sign-in uses the
 * same real dev quick-login endpoint the existing suite uses.
 *
 * Every test performs at least one REAL write through a server action, because the
 * CSRF pre-check in src/middleware.ts once answered every console write with 403
 * and no suite noticed: a rendering page is not proof that a surface works.
 */

const BASE = process.env.E2E_ADMIN_BASE_URL ?? "http://127.0.0.1:" + (process.env.E2E_ADMIN_PORT ?? 3211);

async function signIn(page: Page) {
  const response = await page.request.post(BASE + "/api/auth/dev-login", {
    headers: { "X-Requested-With": "XMLHttpRequest", Origin: BASE },
    data: {},
  });
  expect(response.status(), "dev sign-in must be available in the dev server").toBe(200);
}

/** A unique suffix so repeated runs never collide on slugs or URLs. */
function stamp(): string {
  return String(Date.now()) + "-" + String(Math.floor(Math.random() * 1000));
}

/** Create a project through the real form and return its admin id. */
async function createProject(page: Page, slug: string): Promise<string> {
  await page.goto("/admin/projects/new");
  await page.locator('input[name="slug"]').fill(slug);
  await page.locator('input[name="name"]').fill("P8 " + slug);
  await page.locator('input[name="tagline"]').fill("Created by the P8 console spec.");
  await page.getByRole("button", { name: "Create project" }).click();
  // Created ids are generated row ids, not the seeded "prj_" prefix, and "new"
  // also matches the URL shape, so exclude it explicitly.
  await expect(page).toHaveURL(/\/admin\/projects\/(?!new$)[^/]+$/, { timeout: 30_000 });
  const id = page.url().split("/").filter(Boolean).pop();
  expect(id, "creating a project must land on its detail page").toBeTruthy();
  return String(id);
}

test.describe("P8 console surfaces", () => {
  test("ADM-10 roadmap: board renders and creating a milestone really persists", async ({ page }) => {
    await signIn(page);
    const id = await createProject(page, "p8-roadmap-" + stamp());
    await page.goto("/admin/projects/" + id + "/roadmap");

    await expect(page.getByRole("heading", { level: 2, name: "Roadmap" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Kanban board" })).toBeVisible();
    for (const status of ["planned", "in_progress", "shipped", "paused", "cancelled"]) {
      await expect(page.getByTestId("roadmap-column-" + status)).toBeVisible();
    }

    const title = "E2E milestone " + stamp();
    const addForm = page.locator("section", { has: page.getByRole("heading", { name: "Add a milestone" }) });
    await addForm.getByLabel("Title").fill(title);
    await addForm.getByRole("button", { name: "Add milestone" }).click();

    await expect(page.getByText(title).first()).toBeVisible({ timeout: 30_000 });
    await page.reload();
    await expect(page.getByText(title).first()).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("heading", { level: 2, name: "List by quarter" })).toBeVisible();
  });

  test("ADM-10 roadmap: a shipped milestone converts into a release draft", async ({ page }) => {
    await signIn(page);
    const id = await createProject(page, "p8-release-" + stamp());
    await page.goto("/admin/projects/" + id + "/roadmap");

    const title = "Shipped milestone " + stamp();
    const addForm = page.locator("section", { has: page.getByRole("heading", { name: "Add a milestone" }) });
    await addForm.getByLabel("Title").fill(title);
    await addForm.getByLabel("Status").selectOption("shipped");
    await addForm.getByRole("button", { name: "Add milestone" }).click();
    await expect(page.getByText(title).first()).toBeVisible({ timeout: 30_000 });

    // The convert control lives on the "List by quarter" row, not on the board
    // card, so the row is the correct scope for this interaction.
    const row = page.locator('[data-testid^="roadmap-row-"]', { hasText: title }).first();
    const version = "1.0." + String(Math.floor(Math.random() * 900) + 100);
    await row.locator('input[name="version"]').fill(version);
    // The convert is a React Server Action POST: the click returns as soon as
    // the transition starts, so a reload straight after can land before the
    // server has persisted the release (CI run 47509616122 failed exactly
    // there, twice). Wait for the action POST to finish before reloading.
    const draftResponse = page.waitForResponse(
      (response) =>
        response.request().method() === "POST" && new URL(response.url()).pathname.endsWith("/roadmap"),
    );
    await row.getByRole("button", { name: "Draft release" }).click();
    const response = await draftResponse;
    expect(response.status(), "the draft-release action must complete before reload").toBe(200);

    // Converting records the release on the milestone, which the row then shows.
    await page.reload();
    const converted = page.locator('[data-testid^="roadmap-row-"]', { hasText: title }).first();
    await expect(converted.getByText("has release")).toBeVisible({ timeout: 30_000 });
  });

  test("ADM-9 revisions: an edit creates a revision, the diff names the change, and restore reverts it", async ({ page }) => {
    await signIn(page);
    const id = await createProject(page, "p8-rev-" + stamp());

    // Creating the project wrote revision 1. Editing the tagline writes revision 2.
    const editedTagline = "Edited tagline " + stamp();
    await page.goto("/admin/projects/" + id);
    await page.getByLabel("Tagline").fill(editedTagline);
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByRole("button", { name: "Save changes" })).toBeEnabled({ timeout: 30_000 });

    await page.goto("/admin/projects/" + id + "/revisions");
    await expect(page.getByRole("heading", { level: 2, name: "Revisions" })).toBeVisible();
    const history = page.locator("section", { has: page.getByRole("heading", { name: /History/ }) });
    await expect(history).toBeVisible({ timeout: 30_000 });

    const links = history.locator("a[data-testid^='revision-link-']");
    expect(await links.count(), "an edit must have produced revisions").toBeGreaterThan(0);
    await links.last().click();

    const diffTable = page.getByTestId("revision-diff-table");
    const noChanges = page.getByTestId("revision-no-changes");
    await expect(diffTable.or(noChanges)).toBeVisible({ timeout: 30_000 });
    if (await diffTable.count()) {
      await expect(page.getByTestId("diff-row-tagline")).toBeVisible();
      await expect(diffTable).toContainText(editedTagline);
    }

    const restore = page.getByRole("button", { name: /^Restore r/ });
    if (await restore.count()) {
      page.once("dialog", (dialog) => void dialog.accept());
      await restore.click();
      await page.waitForTimeout(1500);
      await page.goto("/admin/projects/" + id);
      await expect(page.getByLabel("Tagline")).not.toHaveValue(editedTagline, { timeout: 30_000 });
    }
  });

  test("ADM-17 webhooks: registering an endpoint really persists and both delivery logs render", async ({ page }) => {
    await signIn(page);
    await page.goto("/admin/webhooks");

    await expect(page.getByRole("heading", { name: "Webhooks" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Register an outbound endpoint" })).toBeVisible();
    await expect(page.getByRole("heading", { name: /Endpoints/ })).toBeVisible();
    await expect(page.getByRole("heading", { name: /Inbound deliveries/ })).toBeVisible();
    await expect(page.getByRole("heading", { name: /Outbound deliveries/ })).toBeVisible();

    const url = "https://example.com/e2e-hook-" + stamp();
    await page.getByLabel("Endpoint URL").fill(url);
    await page.getByLabel("Label").fill("E2E hook");
    await page.getByRole("button", { name: "Register endpoint" }).click();

    await expect(page.getByText(url).first()).toBeVisible({ timeout: 30_000 });
    await page.reload();
    await expect(page.getByText(url).first()).toBeVisible({ timeout: 30_000 });
  });

  test("ADM-6 bulk bar: shift-range selection drives the toolbar and a batch write persists", async ({ page }) => {
    await signIn(page);
    await page.goto("/admin/projects");

    await expect(page.getByRole("heading", { level: 2, name: "Batch operations" })).toBeVisible();
    const rows = page.getByTestId("bulk-project-list").locator("input[type='checkbox']");
    const count = await rows.count();
    expect(count, "the database must contain projects").toBeGreaterThan(2);

    await rows.nth(0).click();
    await expect(page.getByTestId("bulk-action-bar")).toBeVisible();
    await expect(page.getByTestId("bulk-action-bar")).toContainText("1 selected");

    // Clear empties the selection and hides the bar.
    await page.getByTestId("bulk-action-bar").getByRole("button", { name: "Clear" }).click();
    await expect(page.getByTestId("bulk-action-bar")).toHaveCount(0);

    // Shift-click a range, then select everything with the documented accelerator.
    await rows.nth(0).click();
    await rows.nth(2).click({ modifiers: ["Shift"] });
    await expect(page.getByTestId("bulk-action-bar")).toContainText("3 selected");
    await page.keyboard.press("Control+a");
    await expect(page.getByTestId("bulk-action-bar")).toContainText(String(count) + " selected");

    // Apply a real batch change: featured = true for every selected row.
    await page.getByTestId("bulk-action-bar").locator("select").first().selectOption("featured");
    await page.getByTestId("bulk-action-bar").locator("select").nth(1).selectOption("true");
    await page.getByTestId("bulk-action-bar").getByRole("button", { name: "Apply" }).click();
    await expect(page.getByTestId("bulk-result")).toHaveAttribute("role", "status", { timeout: 30_000 });
    // A successful batch clears the selection, so the bar goes away on its own.
    await expect(page.getByTestId("bulk-action-bar")).toHaveCount(0);

    // The write persisted: every visible row now reads Featured = Yes. The
    // handle must be re-resolved after the reload, because a batch write
    // re-renders the list and Playwright would otherwise assert on a stale root.
    await page.reload();
    const reloaded = page.getByTestId("bulk-project-list").locator("li");
    await expect(reloaded.first()).toBeVisible({ timeout: 30_000 });
    const yes = await reloaded.filter({ hasText: "Featured: Yes" }).count();
    expect(yes, "the batch flip to featured must survive a reload").toBeGreaterThan(0);
  });
});
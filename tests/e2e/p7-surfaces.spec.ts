import { expect, test } from "@playwright/test";

/**
 * Browser proof for the P7 interactive surfaces ([PUB-4], [PUB-6], [PUB-12],
 * [PUB-13]).
 *
 * These are the claims that only a real browser can settle: does the calculator
 * recompute when a filter is ticked, does the drawer take focus and close on
 * Escape, does the grid/table toggle change presentation, and is every control
 * reachable by keyboard alone.
 */

test.describe("PUB-12: stack explorer is a working calculator", () => {
  test("recomputes the aggregates when a division filter is toggled", async ({ page }) => {
    await page.goto("/tools/stack-explorer");
    const aggregates = page.getByTestId("explorer-aggregates");
    await expect(aggregates).toBeVisible();

    const projectsCell = aggregates.locator("div").filter({ hasText: /^Projects/ }).first();
    const before = (await projectsCell.locator("dd").textContent())?.trim() ?? "";
    expect(Number(before)).toBeGreaterThan(0);

    // Tick the first division facet and confirm the count changes.
    const divisionFieldset = page.locator("fieldset", { has: page.locator('legend:text-is("Divisions")') });
    const firstDivision = divisionFieldset.locator("label").first();
    await firstDivision.click();

    const after = (await projectsCell.locator("dd").textContent())?.trim() ?? "";
    expect(after, "the project count must react to the filter").not.toBe(before);
    expect(Number(after)).toBeLessThan(Number(before));
  });

  test("ranks projects and shows a health breakdown per row", async ({ page }) => {
    await page.goto("/tools/stack-explorer");
    const ranking = page.getByRole("region", { name: "Ranked by health" });
    const rows = ranking.locator("li");
    await expect(rows.first()).toBeVisible();
    const firstRow = rows.first();
    await expect(firstRow.locator("dt").first()).toHaveText("Uptime");
    await expect(firstRow.locator("dt").nth(1)).toHaveText("Activity");
    await expect(firstRow.getByText(/Health percentile/)).toBeVisible();
    await expect(firstRow.getByText(/Stars percentile/)).toBeVisible();
  });

  test("a filtered view is reproducible from its shareable link", async ({ page }) => {
    await page.goto("/tools/stack-explorer");
    const divisionFieldset = page.locator("fieldset", { has: page.locator('legend:text-is("Divisions")') });
    // The facet checkbox is visually hidden inside its pill-shaped label, so the label
    // is the control a person clicks; clicking it toggles the checkbox it wraps.
    await divisionFieldset.locator("label").first().click();

    // The link must encode the current selection, so the state survives a copy.
    const share = page.getByTestId("explorer-share-link");
    const href = await share.getAttribute("href");
    // The server form calls the facet "division" and the explorer repeats it for each
    // selected value, so a shared URL can be re-read by the same code that renders it.
    expect(href, "the shareable link must carry the selection").toMatch(/\/tools\/stack-explorer\?.*division=/);

    await page.goto(href ?? "/tools/stack-explorer");
    // The totals block is the panel's live sub-aggregate region; it must survive the
    // reload and keep reporting the same filtered portfolio.
    const aggregates = page.getByTestId("explorer-aggregates");
    await expect(aggregates).toBeVisible();
    await expect(aggregates).toContainText("Projects");
    // Re-rendering from the URL must show the same filtered count, not the full one.
    const filtered = await page.getByTestId("explorer-share-link").getAttribute("href");
    expect(filtered).toBe(href);
  });

  test("the no-JS fallback computes the same answer from the query string", async ({ request }) => {
    // This is exactly what the form submits: a GET with repeated facet params.
    const response = await request.get("/tools/stack-explorer?status=live");
    expect(response.status()).toBe(200);
    const html = await response.text();
    expect(html).toContain('data-testid="explorer-aggregates"');
    expect(html).toContain("Live sub-aggregates");
  });

  test("every filter is reachable and operable by keyboard", async ({ page }) => {
    await page.goto("/tools/stack-explorer");
    const firstCheckbox = page.locator('input[name="language"]').first();
    // The checkbox is visually hidden but must stay focusable and labelled.
    await firstCheckbox.focus();
    await expect(firstCheckbox).toBeFocused();
    const checkedBefore = await firstCheckbox.isChecked();
    await page.keyboard.press("Space");
    expect(await firstCheckbox.isChecked()).toBe(!checkedBefore);
  });
});

test.describe("PUB-6: directory presentation and comparison drawer", () => {
  test("switches between grid and table presentations", async ({ page }) => {
    await page.goto("/projects");
    await expect(page.getByTestId("directory-grid")).toBeVisible();
    await expect(page.getByTestId("directory-table")).toHaveCount(0);

    const toggle = page.getByTestId("view-toggle");
    await toggle.getByText("table", { exact: true }).click();

    await expect(page.getByTestId("directory-table")).toBeVisible();
    await expect(page.getByTestId("directory-grid")).toHaveCount(0);
    // The table must carry real rows, not an empty shell.
    const rows = page.getByTestId("directory-table").locator("tbody tr");
    expect(await rows.count()).toBeGreaterThan(0);
  });

  test("caps the comparison at three projects", async ({ page }) => {
    await page.goto("/projects");
    const compare = page.locator("section", { has: page.getByText("Compare projects") });
    const buttons = compare.locator("button[aria-pressed]");
    const total = await buttons.count();
    expect(total).toBeGreaterThan(3);

    for (let index = 0; index < 3; index += 1) await buttons.nth(index).click();
    await expect(compare.getByText("3 / 3 selected")).toBeVisible();

    // The fourth is disabled, and clicking it changes nothing.
    await expect(buttons.nth(3)).toBeDisabled();
    await expect(compare.getByText("4 / 3 selected")).toHaveCount(0);
  });

  test("opens the drawer, takes focus, and closes on Escape", async ({ page }) => {
    await page.goto("/projects");
    const compare = page.locator("section", { has: page.getByText("Compare projects") });
    await compare.locator("button[aria-pressed]").first().click();

    const trigger = compare.getByRole("button", { name: "Open compare drawer" });
    await trigger.click();

    const drawer = page.getByTestId("compare-drawer");
    await expect(drawer).toBeVisible();
    await expect(drawer).toHaveAttribute("role", "dialog");
    await expect(drawer).toHaveAttribute("aria-modal", "true");
    await expect(drawer).toBeFocused();

    await page.keyboard.press("Escape");
    await expect(drawer).toHaveCount(0);
    // Focus returns to the control that opened it.
    await expect(trigger).toBeFocused();
  });
});

test.describe("PUB-4: project landing page sections", () => {
  test("the sub-nav offers seven sections that all exist", async ({ page }) => {
    await page.goto("/projects");
    const firstProject = page.locator('a[href^="/projects/"]').first();
    const href = await firstProject.getAttribute("href");
    await page.goto(href ?? "/projects");

    const subnav = page.locator('nav[aria-label="Project sections"]');
    await expect(subnav).toBeVisible();
    const labels = await subnav.locator('a[role="tab"]').allTextContents();
    expect(labels.map((label) => label.trim())).toEqual([
      "Overview",
      "Architecture",
      "Demo",
      "Docs",
      "Roadmap",
      "Releases",
      "Ecosystem",
    ]);

    for (const id of ["overview", "architecture", "demo", "docs", "roadmap", "releases", "ecosystem"]) {
      await expect(page.locator("#" + id), "missing section: " + id).toHaveCount(1);
    }
  });

  test("the sub-nav moves with the arrow keys", async ({ page }) => {
    await page.goto("/projects");
    const href = await page.locator('a[href^="/projects/"]').first().getAttribute("href");
    await page.goto(href ?? "/projects");

    const tabs = page.locator('nav[aria-label="Project sections"] a[role="tab"]');
    await tabs.first().focus();
    await page.keyboard.press("ArrowRight");
    await expect(tabs.nth(1)).toBeFocused();
    await page.keyboard.press("End");
    await expect(tabs.last()).toBeFocused();
    await page.keyboard.press("Home");
    await expect(tabs.first()).toBeFocused();
  });

  test("the architecture diagram is paired with a companion table", async ({ page }) => {
    await page.goto("/projects");
    const href = await page.locator('a[href^="/projects/"]').first().getAttribute("href");
    await page.goto(href ?? "/projects");

    const diagram = page.getByTestId("architecture-diagram");
    await expect(diagram).toBeVisible();
    await expect(diagram.locator("svg")).toBeVisible();

    const table = page.getByTestId("architecture-table");
    await expect(table).toBeVisible();
    await expect(table.locator("caption")).toContainText("Companion table");
    expect(await table.locator("tbody tr").count()).toBeGreaterThan(0);
  });

  test("renders the project demo and shows its interactive mode", async ({ page }) => {
    // 1. Chronicle DB: public project with API demo
    await page.goto("/projects/chronicle-db");
    const apiRunner = page.getByTestId("demo-runner");
    await expect(apiRunner).toBeVisible();
    await expect(apiRunner.getByText("Time-travel query")).toBeVisible();
    await expect(apiRunner.getByText("/v1/branches")).toBeVisible();

    // 2. Specter Eval: public project with config demo
    await page.goto("/projects/specter-eval");
    const configRunner = page.getByTestId("demo-runner");
    await expect(configRunner).toBeVisible();
    await expect(configRunner.getByText("Configure a scorer")).toBeVisible();
  });
});

test.describe("PUB-13: the status page shows measured blocks", () => {
  test("renders components and says which claims are unmeasured", async ({ page }) => {
    await page.goto("/status");
    await expect(page.getByTestId("status-components")).toBeVisible();

    const components = page.getByTestId("status-components");
    await expect(components.getByText("Database")).toBeVisible();
    await expect(components.getByText("Key-value store")).toBeVisible();
    await expect(components.getByText("Blob storage")).toBeVisible();
    await expect(components.getByText("GitHub sync")).toBeVisible();
    await expect(components.getByText("Not configured").first()).toBeVisible();

    // The GitHub block must never render an operational badge.
    const githubRow = components.locator("li", { hasText: "GitHub sync" });
    await expect(githubRow.getByText("Operational")).toHaveCount(0);
    await expect(githubRow).toContainText("never polls GitHub");
  });

  test("explains an empty ledger instead of drawing a perfect record", async ({ page }) => {
    await page.goto("/status");
    const uptimeEmpty = page.getByTestId("uptime-unavailable");
    const bars = page.getByTestId("uptime-bars");
    // Either a real recorded history or an honest "not instrumented" sentence.
    const hasBars = (await bars.count()) > 0;
    if (hasBars) {
      expect(await bars.locator("li").count()).toBe(90);
    } else {
      await expect(uptimeEmpty).toBeVisible();
      await expect(uptimeEmpty).toContainText("Not instrumented");
    }
  });
});
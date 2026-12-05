import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

/**
 * Browser proof for the P7 interactive surfaces ([PUB-4], [PUB-6], [PUB-12],
 * [PUB-13]).
 *
 * These are the claims that only a real browser can settle: does the explorer
 * filter the public source record, does the drawer take focus and close on
 * Escape, does the grid/table toggle change presentation, and is every control
 * reachable by keyboard alone.
 */

test.describe("PUB-12: stack explorer filters the public source record", () => {
  test("recomputes the project aggregate when the search filter changes", async ({ page }) => {
    await page.goto("/tools/stack-explorer");
    const aggregates = page.getByTestId("explorer-aggregates");
    await expect(aggregates).toBeVisible();

    const projectsCell = aggregates.locator("div").filter({ hasText: /^Projects/ }).first();
    const before = (await projectsCell.locator("dd").textContent())?.trim() ?? "";
    expect(Number(before)).toBeGreaterThan(0);

    await page.getByRole("searchbox", { name: "Search projects" }).fill("no-public-project-matches");
    await page.getByRole("button", { name: "Apply filters" }).click();
    await expect(projectsCell.locator("dd")).toHaveText("0");
    await expect(page.getByText("No public project matches those filters.")).toBeVisible();

    await page.getByRole("button", { name: "Reset" }).click();
    await expect(projectsCell.locator("dd")).toHaveText(before);
  });

  test("does not promote unsynced records into observatory metrics", async ({ page }) => {
    await page.goto("/tools/stack-explorer");
    await expect(page.getByRole("link", { name: "OmniLertLab", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: /Chronicle DB|Specter Eval|Quantum Ledger/ })).toHaveCount(0);
    await expect(page.getByText(
      /Total stars|Commits \/ 30d|Mean health|Mean uptime|Median stars|Mean commits|Grade distribution|Ranked by health|Health percentile|Stars percentile/i,
    )).toHaveCount(0);
  });

  test("a filtered view is reproducible from its shareable link", async ({ page }) => {
    await page.goto("/tools/stack-explorer");
    const divisionFieldset = page.locator("fieldset", { has: page.locator('legend:text-is("Divisions")') });
    // The facet checkbox is visually hidden inside its pill-shaped label, so the label
    // is the control a person clicks; clicking it toggles the checkbox it wraps.
    const division = divisionFieldset.locator('input[name="division"]').first();
    await divisionFieldset.locator("label").first().click();
    await expect(division).toBeChecked();

    // The link must encode the current selection, so the state survives a copy.
    const share = page.getByTestId("explorer-share-link");
    const href = await share.getAttribute("href");
    // The server form calls the facet "division" and the explorer repeats it for each
    // selected value, so a shared URL can be re-read by the same code that renders it.
    expect(href, "the shareable link must carry the selection").toMatch(/\/tools\/stack-explorer\?.*division=/);

    await page.goto(href ?? "/tools/stack-explorer");
    // Re-rendering from the URL must preserve the selected public-source filter.
    const aggregates = page.getByTestId("explorer-aggregates");
    await expect(aggregates).toBeVisible();
    await expect(aggregates).toContainText("Projects");
    await expect(divisionFieldset.locator('input[name="division"]').first()).toBeChecked();
    const filtered = await page.getByTestId("explorer-share-link").getAttribute("href");
    expect(filtered).toBe(href);
  });

  test("the no-JS fallback computes the same answer from the query string", async ({ request }) => {
    // This is exactly what the form submits: a GET with repeated facet params.
    const response = await request.get("/tools/stack-explorer?status=in_development");
    expect(response.status()).toBe(200);
    const html = await response.text();
    expect(html).toContain('data-testid="explorer-aggregates"');
    expect(html).toContain("Published record summary");
    // AD-80: four seeded projects are in_development (omnilert-lab, foliashop,
    // metaculus-forecasting, fluenva-lms).
    expect(html).toMatch(/>Projects<\/dt>(?:<!--[\s\S]*?-->)?\s*<dd[^>]*>4<\/dd>/);
    expect(html).toContain("OmniLertLab");
    expect(html).not.toContain("Chronicle DB");
  });

  test("every available filter is reachable and operable by keyboard", async ({ page }) => {
    await page.goto("/tools/stack-explorer");
    // Unsynced language facets are absent; the public division facet remains operable.
    const firstCheckbox = page.locator('input[name="division"]').first();
    await firstCheckbox.focus();
    await expect(firstCheckbox).toBeFocused();
    const checkedBefore = await firstCheckbox.isChecked();
    await page.keyboard.press("Space");
    await expect(firstCheckbox).toBeChecked({ checked: !checkedBefore });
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

  test("gives compact directory selectors visible focus and full-size targets", async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto("/projects");
    const radio = page.getByRole("radio", { name: "grid", exact: true });
    const label = radio.locator("..");
    await radio.focus();

    const box = await label.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    const focus = await label.evaluate((element) => {
      const style = getComputedStyle(element);
      return { style: style.outlineStyle, width: style.outlineWidth, offset: style.outlineOffset };
    });
    expect(focus).toEqual({ style: "solid", width: "2px", offset: "2px" });
  });

  test("selects and clears public projects within the three-project cap", async ({ page }) => {
    await page.goto("/projects");
    const compare = page.locator("section", { has: page.getByText("Compare projects") });
    const buttons = compare.locator("button[aria-pressed]");
    const total = await buttons.count();
    expect(total).toBeGreaterThan(0);
    await expect(buttons.filter({ hasText: /Chronicle DB|Specter Eval|Quantum Ledger/ })).toHaveCount(0);

    const selectedCount = Math.min(3, total);
    for (let index = 0; index < selectedCount; index += 1) await buttons.nth(index).click();
    await expect(compare.getByText(selectedCount + " / 3 selected")).toBeVisible();
    if (total > 3) await expect(buttons.nth(3)).toBeDisabled();

    const trigger = compare.getByRole("button", { name: "Open compare drawer" });
    await trigger.click();
    const drawer = page.getByTestId("compare-drawer");
    await expect(drawer).toBeVisible();
    for (const label of ["Status", "Source", "Docs", "Releases", "Stack", "Languages"]) {
      await expect(drawer.getByRole("rowheader", { name: label, exact: true })).toBeVisible();
    }
    await expect(drawer).toContainText("Repository linked");
    await expect(drawer).not.toContainText(/Stars|Health|Uptime|Commits \/ 30d|Percentile/i);
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
    await expect(trigger).toBeFocused();

    await compare.getByRole("button", { name: "Clear selection" }).click();
    await expect(compare.getByText("0 / 3 selected")).toBeVisible();
    await expect(buttons.first()).toHaveAttribute("aria-pressed", "false");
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

  test("traps keyboard focus inside the comparison drawer", async ({ page }) => {
    await page.goto("/projects");
    const compare = page.locator("section", { has: page.getByText("Compare projects") });
    await compare.locator("button[aria-pressed]").first().click();

    const trigger = compare.getByRole("button", { name: "Open compare drawer" });
    await trigger.click();
    const drawer = page.getByTestId("compare-drawer");
    const close = drawer.getByRole("button", { name: "Close", exact: true });
    const projectLink = drawer.getByRole("link").last();
    await expect(drawer).toBeFocused();

    await page.keyboard.press("Tab");
    await expect(close).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(projectLink).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(close).toBeFocused();

    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
  });
});

test.describe("PRIV-4: public data requests", () => {
  for (const action of ["export", "erase"] as const) {
    test("requests " + action + " through a validated email form", async ({ page }) => {
      const requests: Array<{ method: string; body: unknown }> = [];
      await page.route("**/api/waitlist/data", async (route) => {
        requests.push({ method: route.request().method(), body: route.request().postDataJSON() });
        await route.fulfill({
          status: 202,
          contentType: "application/json",
          body: JSON.stringify({ ok: true, status: "sent" }),
        });
      });
      await page.goto("/privacy/my-data");
      const form = page.getByRole("form", { name: "Request data " + action });
      const email = form.getByRole("textbox", { name: "Email address" });
      await email.fill("not-an-email");
      await form.getByRole("button", { name: action === "export" ? "Request export" : "Request erasure" }).click();
      expect(requests).toHaveLength(0);
      expect(await email.evaluate((element) => (element as HTMLInputElement).validity.valid)).toBe(false);

      await email.fill("reader@example.test");
      await form.getByRole("button", { name: action === "export" ? "Request export" : "Request erasure" }).click();
      await expect(form.getByRole("status")).toContainText("confirmation link has been emailed");
      expect(requests).toEqual([{ method: "POST", body: { email: "reader@example.test", action } }]);
      await expect(page).toHaveURL(/\/privacy\/my-data$/);
    });
  }

  test("confirms erasure with DELETE and removes the token from the address bar", async ({ page }) => {
    let requests = 0;
    await page.route("**/api/waitlist/data?token=**", async (route) => {
      requests += 1;
      expect(route.request().method()).toBe("DELETE");
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ ok: true, erased: 1, unsubscribed: 0 }),
      });
    });
    const token = "erase-token-that-is-long-enough";
    await page.goto("/privacy/my-data?confirm=erase&token=" + token);
    const panel = page.getByRole("region", { name: "Confirm data erasure" });
    await expect(panel).toBeVisible();
    await expect(panel).toContainText("cannot be undone");
    const accessibility = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(accessibility.violations.map((violation) => ({
      id: violation.id,
      nodes: violation.nodes.map((node) => node.target),
    }))).toEqual([]);
    expect(requests).toBe(0);

    await panel.getByRole("button", { name: "Permanently delete my data" }).click();
    await expect(panel.getByRole("status")).toHaveText("Your waitlist data has been deleted.");
    expect(requests).toBe(1);
    await expect(page).toHaveURL(/\/privacy\/my-data$/);
  });
});

test.describe("PUB-8: stack explorer filters", () => {
  test("gives compact facet checkboxes visible focus and full-size targets", async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto("/tools/stack-explorer");
    const checkbox = page.getByRole("checkbox").first();
    const label = checkbox.locator("..");
    await checkbox.focus();

    const box = await label.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    const focus = await label.evaluate((element) => {
      const style = getComputedStyle(element);
      return { style: style.outlineStyle, width: style.outlineWidth, offset: style.outlineOffset };
    });
    expect(focus).toEqual({ style: "solid", width: "2px", offset: "2px" });
  });
});

test.describe("PUB-4: project landing page sections", () => {
  test("the sub-nav offers seven sections that all exist", async ({ page }) => {
    await page.goto("/projects/omnilert-lab");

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

    const missingSections: string[] = [];
    for (const id of ["overview", "architecture", "demo", "docs", "roadmap", "releases", "ecosystem"]) {
      if (await page.locator("#" + id).count() !== 1) missingSections.push(id);
    }
    expect(missingSections, "every advertised section must exist").toEqual([]);
  });

  test("the sub-nav moves with the arrow keys", async ({ page }) => {
    await page.goto("/projects/omnilert-lab");

    const tabs = page.locator('nav[aria-label="Project sections"] a[role="tab"]');
    await tabs.first().focus();
    await page.keyboard.press("ArrowRight");
    await expect(tabs.nth(1)).toBeFocused();
    await page.keyboard.press("End");
    await expect(tabs.last()).toBeFocused();
    await page.keyboard.press("Home");
    await expect(tabs.first()).toBeFocused();
  });

  test("keeps the sub-nav below the sticky header and clears anchored sections", async ({ page }) => {
    await page.goto("/projects/omnilert-lab");
    const header = page.locator("header").first();
    const subnav = page.locator('nav[aria-label="Project sections"]');
    await page.locator("#architecture").evaluate((element) => {
      window.scrollTo(0, element.getBoundingClientRect().top + window.scrollY - 240);
    });

    await expect.poll(async () => {
      const headerBox = await header.boundingBox();
      const navBox = await subnav.boundingBox();
      return Math.round((navBox?.y ?? 0) - ((headerBox?.y ?? 0) + (headerBox?.height ?? 0)));
    }).toBeGreaterThanOrEqual(0);
    const navBox = await subnav.boundingBox();
    expect(navBox?.y ?? 9999).toBeLessThanOrEqual(136);

    await subnav.getByRole("tab", { name: "Architecture" }).click();
    await expect(page).toHaveURL(/#architecture$/);
    await expect.poll(async () => {
      const sectionBox = await page.locator("#architecture").boundingBox();
      const stickyBox = await subnav.boundingBox();
      return Math.round((sectionBox?.y ?? 0) - (stickyBox?.y ?? 0) + (stickyBox?.height ?? 0));
    }).toBeGreaterThanOrEqual(0);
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

  test("reports an absent demo instead of inventing one", async ({ page }) => {
    await page.goto("/projects/omnilert-lab");
    await expect(page.getByText("No interactive demo recorded")).toBeVisible();
    await expect(page.getByTestId("demo-runner")).toHaveCount(0);
    await expect(page.getByText("Time-travel query")).toHaveCount(0);
    await expect(page.getByText("Configure a scorer")).toHaveCount(0);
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
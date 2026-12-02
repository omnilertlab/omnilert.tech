import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const DESIGN_TOKENS = [
  "--background",
  "--surface",
  "--surface-subtle",
  "--foreground",
  "--muted-foreground",
  "--border",
  "--border-strong",
  "--accent",
  "--ring",
  "--status-ok",
  "--status-warn",
  "--status-danger",
  "--status-info",
];

test.describe("founder-led public shell", () => {
  test("exposes the semantic design system, Geist type and visible keyboard focus", async ({ page }) => {
    await page.goto("/");

    const tokens = await page.evaluate((names) => {
      const style = getComputedStyle(document.documentElement);
      return {
        values: names.map((name) => style.getPropertyValue(name).trim()),
        bodyFont: getComputedStyle(document.body).fontFamily,
      };
    }, DESIGN_TOKENS);

    expect(tokens.values.every((value) => value.length > 0)).toBe(true);
    expect(tokens.bodyFont).toMatch(/Geist/i);

    const projectsLink = page.getByRole("link", { name: "View projects", exact: true });
    await expect(projectsLink).toBeVisible();
    await projectsLink.focus();
    const focus = await projectsLink.evaluate((element) => {
      const style = getComputedStyle(element);
      return { width: style.outlineWidth, style: style.outlineStyle, offset: style.outlineOffset };
    });
    expect(focus).toEqual({ width: "2px", style: "solid", offset: "2px" });
  });

  test("switches theme without a flash and remembers the choice", async ({ page }) => {
    await page.goto("/");
    const toggle = page.getByRole("button", { name: /Switch to .* theme|Toggle theme/ });
    await expect(toggle).toBeVisible();
    const before = await page.locator("html").getAttribute("class");
    await toggle.click();
    await expect(page.locator("html")).not.toHaveAttribute("class", before ?? "");
    const stored = await page.evaluate(() => localStorage.getItem("theme"));
    expect(stored).toMatch(/^(light|dark)$/);
  });

  test("uses a lightweight search route instead of a global command palette", async ({ page }) => {
    await page.goto("/projects");
    const search = page.getByRole("banner").getByRole("link", { name: "Search", exact: true });
    await expect(search).toHaveAttribute("href", "/search");
    await search.click();
    await expect(page).toHaveURL(/\/search$/);
    await expect(page.getByRole("heading", { level: 1, name: /search/i })).toBeVisible();
    await expect(page.getByRole("banner").getByRole("button", { name: /search/i })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Search", exact: true })).toBeVisible();
  });

  test("opens mobile navigation as a dismissible dialog with full-size controls", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto("/");
    const trigger = page.getByRole("button", { name: "Menu", exact: true });
    await expect(trigger).toBeVisible();
    const box = await trigger.boundingBox();
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);

    await trigger.click();
    const dialog = page.getByRole("dialog", { name: "Navigation menu" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("link", { name: "Projects", exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  test("keeps public controls at least 44px through the tablet boundary", async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto("/");
    const controls = [
      page.getByRole("banner").getByRole("link", { name: "Search", exact: true }),
      page.getByRole("button", { name: /Switch to .* theme|Toggle theme/ }),
      page.getByRole("button", { name: "Menu", exact: true }),
      page.getByTestId("project-ledger").getByRole("link", { name: "View source" }).first(),
    ];
    for (const control of controls) {
      const box = await control.boundingBox();
      expect(box?.width ?? 0, await control.innerText()).toBeGreaterThanOrEqual(44);
      expect(box?.height ?? 0, await control.innerText()).toBeGreaterThanOrEqual(44);
    }

    await page.getByRole("button", { name: "Menu", exact: true }).click();
    const close = page.getByRole("button", { name: "Close navigation menu" });
    const closeBox = await close.boundingBox();
    expect(closeBox?.width ?? 0).toBeGreaterThanOrEqual(44);
    expect(closeBox?.height ?? 0).toBeGreaterThanOrEqual(44);

    await page.goto("/projects/omnilert-lab");
    const sectionTab = page.getByRole("tablist", { name: "Project sections" }).getByRole("tab").first();
    const sectionBox = await sectionTab.boundingBox();
    expect(sectionBox?.width ?? 0).toBeGreaterThanOrEqual(44);
    expect(sectionBox?.height ?? 0).toBeGreaterThanOrEqual(44);
    await sectionTab.focus();
    const sectionFocus = await sectionTab.evaluate((element) => {
      const style = getComputedStyle(element);
      const probe = document.createElement("span");
      probe.style.color = "hsl(var(--ring))";
      document.body.append(probe);
      const ring = getComputedStyle(probe).color;
      probe.remove();
      return { color: style.outlineColor, ring };
    });
    expect(sectionFocus.color).toBe(sectionFocus.ring);
  });

  test("copies a project Markdown URL without navigating away", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("/projects/omnilert-lab");
    const copy = page.getByRole("button", { name: /\.md URL/ });
    await copy.click();
    await expect(copy).toHaveText("Copied");
    await expect(copy).toHaveAccessibleName(/^Copied \.md URL/);
    await expect(page).toHaveURL(/\/projects\/omnilert-lab$/);
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("/projects/omnilert-lab.md");
  });

  test("keeps substantive public paragraphs at 16px or larger", async ({ page }) => {
    for (const route of [
      "/",
      "/projects",
      "/ecosystem",
      "/division/infrastructure",
      "/roadmap",
      "/docs",
      "/docs/api",
      "/about",
      "/search",
      "/status",
      "/tools/stack-explorer",
      "/privacy/my-data",
      "/projects/omnilert-lab",
      "/projects/omnilert-lab/changelog",
      "/changelog",
    ]) {
      await page.goto(route);
      const undersized = await page.evaluate(() =>
        Array.from(document.querySelectorAll("main p"))
          .filter((paragraph) => (paragraph.textContent?.trim().length ?? 0) >= 40 && parseFloat(getComputedStyle(paragraph).fontSize) < 16)
          .map((paragraph) => ({ text: paragraph.textContent?.trim(), size: getComputedStyle(paragraph).fontSize })),
      );
      expect(undersized, route).toEqual([]);
    }
  });

  test("declares a solid fallback for approved blurred surfaces", async ({ page }) => {
    await page.goto("/");
    const hasFallback = await page.evaluate(() => {
      const rules = Array.from(document.styleSheets).flatMap((sheet) => Array.from(sheet.cssRules));
      return rules.some((rule) =>
        rule instanceof CSSSupportsRule
        && rule.conditionText.includes("backdrop-filter")
        && rule.cssText.includes(".surface-blur")
        && rule.cssText.includes("background-color"),
      );
    });
    expect(hasFallback).toBe(true);
    await expect(page.locator("header").first()).toHaveClass(/surface-blur/);
  });

  test("keeps every core viewport free of horizontal overflow", async ({ page }) => {
    for (const width of [320, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/");
      const dimensions = await page.evaluate(() => ({
        viewport: document.documentElement.clientWidth,
        content: document.documentElement.scrollWidth,
      }));
      expect(dimensions.content, `horizontal overflow at ${width}px`).toBeLessThanOrEqual(dimensions.viewport);
    }
  });
});

test.describe("editorial motion system", () => {
  test("uses one opacity-only editorial entrance without decorative travel", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/");
    const items = page.locator("[data-editorial-hero-item]");
    await expect(items).toHaveCount(2);
    const motion = await items.evaluateAll((elements) => elements.map((element) => {
      const style = getComputedStyle(element);
      return { name: style.animationName, transform: style.transform, duration: style.animationDuration };
    }));
    expect(motion.every((item) => item.name === "editorial-fade-in")).toBe(true);
    expect(motion.every((item) => item.transform === "none")).toBe(true);
    expect(motion.every((item) => parseFloat(item.duration) <= 0.24)).toBe(true);
  });

  test("draws the project source rule without shifting the ledger", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/");
    const row = page.locator('[data-project-slug="omnilert-lab"]');
    const before = await row.evaluate((element) => ({
      box: element.getBoundingClientRect().toJSON(),
      documentTop: element.getBoundingClientRect().top + window.scrollY,
      transform: getComputedStyle(element, "::before").transform,
    }));
    await row.hover();
    await expect.poll(() => row.evaluate((element) => getComputedStyle(element, "::before").transform)).not.toBe(before.transform);
    const after = await row.evaluate((element) => ({
      box: element.getBoundingClientRect().toJSON(),
      documentTop: element.getBoundingClientRect().top + window.scrollY,
    }));
    expect(after.documentTop).toBe(before.documentTop);
    expect({ width: after.box.width, height: after.box.height, left: after.box.left }).toEqual({
      width: before.box.width,
      height: before.box.height,
      left: before.box.left,
    });
  });

  test("aligns the project section indicator with the selected tab", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/projects/omnilert-lab");
    const tabs = page.getByRole("tablist", { name: "Project sections" });
    const releases = tabs.getByRole("tab", { name: "Releases" });
    await releases.click();
    await expect(releases).toHaveAttribute("aria-selected", "true");
    const indicator = await page.getByTestId("project-section-indicator").boundingBox();
    const selected = await releases.boundingBox();
    expect(indicator).not.toBeNull();
    expect(selected).not.toBeNull();
    expect(Math.abs((indicator?.x ?? 0) - (selected?.x ?? 0))).toBeLessThanOrEqual(2);
    expect(Math.abs((indicator?.width ?? 0) - (selected?.width ?? 0))).toBeLessThanOrEqual(2);
  });

  test("cross-fades directory views and removes the animation for reduced motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/projects");
    const view = page.getByTestId("directory-view");
    await expect(view).toHaveCSS("animation-name", "editorial-view-in");
    await page.getByText("table", { exact: true }).click();
    await expect(page.getByTestId("directory-table")).toBeVisible();
    await expect(view).toHaveCSS("animation-name", "editorial-view-in");

    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.reload();
    await expect(page.getByTestId("directory-view")).toHaveCSS("animation-name", "none");
    await expect(page.getByTestId("directory-grid")).toBeVisible();
  });

  test("fades the mobile dialog without translating the panel", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/");
    await page.getByRole("button", { name: "Menu", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Navigation menu" });
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveCSS("animation-name", "editorial-dialog-in");
    await expect(dialog).toHaveCSS("transform", "none");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  });

  test("keeps release and roadmap surfaces flat instead of card-like", async ({ page }) => {
    await page.goto("/");
    const ledger = page.getByTestId("release-roadmap-ledger");
    await expect(ledger).toHaveCSS("border-radius", "0px");
    await expect(ledger).toHaveCSS("box-shadow", "none");
  });
});

test.describe("truthful project records", () => {
  test("provides a rendered social image for the site and project pages", async ({ page }) => {
    // meta og:image is absolute (canonical host); fetch the same path from the
    // server under test instead of reaching the live domain.
    const localImage = (value: string | null): string => {
      const url = new URL(value ?? "/", page.url());
      return new URL(url.pathname + url.search, page.url()).toString();
    };
    await page.goto("/");
    const rootImage = page.locator('meta[property="og:image"]').first();
    await expect(rootImage).toHaveAttribute("content", /opengraph-image/);
    const rootResponse = await page.request.get(localImage(await rootImage.getAttribute("content")));
    expect(rootResponse.status()).toBe(200);
    expect(rootResponse.headers()["content-type"]).toContain("image/png");

    await page.goto("/projects/omnilert-lab");
    const projectImage = page.locator('meta[property="og:image"]').first();
    await expect(projectImage).toHaveAttribute("content", /opengraph-image/);
    const projectResponse = await page.request.get(localImage(await projectImage.getAttribute("content")));
    expect(projectResponse.status()).toBe(200);
    expect(projectResponse.headers()["content-type"]).toContain("image/png");
  });

  test("keeps demo projects displayable but non-indexable", async ({ page }) => {
    await page.goto("/projects/edge-pulse");
    await expect(page.getByRole("heading", { level: 1, name: "Edge Pulse" })).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveCount(1);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/i);
  });

  test("references the root founder entity from project structured data", async ({ page }) => {
    await page.goto("/projects/omnilert-lab");
    const nodes = await page.locator('script[type="application/ld+json"]').evaluateAll((scripts) =>
      scripts.map((script) => JSON.parse(script.textContent ?? "null")),
    );
    const project = nodes.find((node) => node?.["@type"] === "SoftwareSourceCode");
    expect(project?.author).toMatchObject({ "@id": expect.stringMatching(/\/about#founder$/) });
  });

  test("shows only publication and source records in the stack explorer", async ({ page }) => {
    await page.goto("/tools/stack-explorer");
    await expect(page.getByRole("heading", { level: 1, name: "Stack explorer" })).toBeVisible();
    await expect(page.getByTestId("explorer-aggregates")).toContainText(/Projects/);
    await expect(page.getByTestId("explorer-aggregates")).toContainText(/Published docs/);
    await expect(page.getByTestId("explorer-aggregates")).toContainText(/releases/i);
    await expect(page.getByRole("main")).not.toContainText(/Total stars|Mean health|Mean uptime|Commits \/ 30d|Ranked by health|percentile|Grade distribution/i);
  });

  test("does not present unsynced popularity, uptime or derived health as project evidence", async ({ page }) => {
    await page.goto("/projects/omnilert-lab");
    await expect(page.getByRole("heading", { level: 1, name: "Omnilert Lab" })).toBeVisible();
    await expect(page.getByText(/Uptime \/ 90d|Health score|Health grade/i)).toHaveCount(0);
    await expect(page.getByText(/Stars|Commits \/ 30d/i)).toHaveCount(0);

    await page.goto("/projects");
    await page.getByText("table", { exact: true }).click();
    const table = page.getByTestId("directory-table");
    await expect(table).toBeVisible();
    await expect(table).not.toContainText(/Stars|Uptime|Health|Commits \/ 30d/i);
    await expect(table).toContainText(/Source/i);
  });
});

test.describe("founder page", () => {
  test("attributes the work to Mehrshad Hamavandy without invented history or divisions", async ({ page }) => {
    await page.goto("/about");
    await expect(page.getByRole("heading", { level: 1, name: "Mehrshad Hamavandy" })).toBeVisible();
    await expect(page.getByText(/^Mehrshad Hamavandy founded Omnilert Lab and builds its software platform./)).toBeVisible();
    await expect(page.getByRole("main").getByText(/Founded\s+\d{4}/i)).toHaveCount(0);
    await expect(page.getByRole("heading", { name: /practices, one operating standard/i })).toHaveCount(0);
  });
});

test.describe("founder-led homepage", () => {
  test("identifies Mehrshad Hamavandy and presents the public work as a source ledger", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(/build useful software/i);
    await expect(page.getByText("Mehrshad Hamavandy", { exact: true }).first()).toBeVisible();
    await expect(page.getByText(/Founder/i).first()).toBeVisible();
    const ledger = page.getByTestId("project-ledger");
    await expect(ledger.locator("article")).not.toHaveCount(0);
    await expect(ledger.getByRole("link", { name: /omnilert lab/i }).first()).toBeVisible();
    await expect(page.getByRole("region", { name: "Latest releases and roadmap" })).toBeVisible();
  });

  test("does not invent popularity, uptime, health or aggregate activity", async ({ page }) => {
    await page.goto("/");
    const ledger = page.getByTestId("project-ledger");
    await expect(ledger).not.toContainText(/Stars|Uptime|Health grade|Commits \/ 30d/i);
    await expect(page.getByRole("main")).not.toContainText(/inflated|simulated|fictional/i);
    await expect(page.getByRole("region", { name: "Studio pulse" })).toHaveCount(0);
    await expect(page.getByRole("region", { name: "Project showcase" })).toHaveCount(0);
    await expect(page.getByRole("region", { name: "Ecosystem preview" })).toHaveCount(0);
    await expect(page.locator(".observatory-orbit, .observatory-scan, .reveal-line")).toHaveCount(0);
  });

  test("does not poll public activity in the background", async ({ page }) => {
    let requests = 0;
    await page.route("**/api/pulse", async (route) => {
      requests += 1;
      await route.fulfill({ status: 304, body: "" });
    });
    await page.clock.install();
    await page.goto("/");
    await page.clock.runFor(120_000);
    expect(requests).toBe(0);
  });

  test("exposes verified repository links with safe external behavior", async ({ page }) => {
    await page.goto("/");
    const source = page.getByTestId("project-ledger").getByRole("link", { name: "View source" }).first();
    await expect(source).toHaveAttribute("href", /^https:\/\/github\.com\//);
    await expect(source).toHaveAttribute("target", "_blank");
    await expect(source).toHaveAttribute("rel", /noopener/);
    await expect(source).toHaveAttribute("rel", /noreferrer/);
  });

  test("meets automated WCAG A/AA checks in both themes", async ({ page }) => {
    await page.goto("/");
    for (const theme of ["dark", "light"]) {
      await page.evaluate((value) => localStorage.setItem("theme", value), theme);
      await page.reload();
      await expect(page.locator("html")).toHaveClass(new RegExp(theme));
      const scan = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(scan.violations.map((violation) => ({
        id: violation.id,
        nodes: violation.nodes.map((node) => node.target),
      }))).toEqual([]);
    }
  });

  test("respects reduced motion without decorative homepage animation", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    const animated = await page.locator("main *").evaluateAll((elements) =>
      elements.filter((element) => parseFloat(getComputedStyle(element).animationDuration) > 0).length,
    );
    expect(animated).toBe(0);
  });
});

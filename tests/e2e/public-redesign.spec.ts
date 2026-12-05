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
  test("exposes the semantic design system, Space Grotesk type and visible keyboard focus", async ({ page }) => {
    await page.goto("/");

    const tokens = await page.evaluate((names) => {
      const style = getComputedStyle(document.documentElement);
      return {
        values: names.map((name) => style.getPropertyValue(name).trim()),
        bodyFont: getComputedStyle(document.body).fontFamily,
      };
    }, DESIGN_TOKENS);

    expect(tokens.values.every((value) => value.length > 0)).toBe(true);
    expect(tokens.bodyFont).toMatch(/Space Grotesk/i);

    const projectsLink = page.getByRole("link", { name: "View work", exact: true });
    await expect(projectsLink).toBeVisible();
    await projectsLink.focus();
    const focus = await projectsLink.evaluate((element) => {
      const style = getComputedStyle(element);
      return { width: style.outlineWidth, style: style.outlineStyle, offset: style.outlineOffset };
    });
    expect(focus).toEqual({ width: "2px", style: "solid", offset: "2px" });
  });

  // AD-80: the site is dark-only (forcedTheme="dark"); there is no theme
  // toggle and no stored theme choice. The single dark theme must survive a
  // reload and must not be flippable from the UI.
  test("is dark-only with no theme toggle", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("button", { name: /Switch to .* theme|Toggle theme/ })).toHaveCount(0);
    await expect(page.locator("html")).toHaveClass(/dark/);
    const stored = await page.evaluate(() => localStorage.getItem("theme"));
    expect(stored).toBeNull();
    await page.reload();
    await expect(page.locator("html")).toHaveClass(/dark/);
  });

  // AD-80: the header carries no Search link and no command palette; search
  // is a plain server-rendered route reached directly.
  test("uses a lightweight search route instead of a global command palette", async ({ page }) => {
    await page.goto("/");
    await page.keyboard.press("Control+k");
    await expect(page.locator("[cmdk-input]")).toHaveCount(0);
    await expect(page.getByRole("banner").getByRole("button", { name: /search/i })).toHaveCount(0);

    await page.goto("/search");
    await expect(page).toHaveURL(/\/search$/);
    await expect(page.getByRole("heading", { level: 1, name: /search/i })).toBeVisible();
    await expect(page.getByRole("button", { name: "Search", exact: true })).toBeVisible();
  });

  test("opens mobile navigation as a dismissible dialog with full-size controls", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto("/");
    const trigger = page.getByRole("button", { name: "Open navigation menu", exact: true });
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
      page.getByRole("banner").getByRole("link", { name: "Contact", exact: true }),
      page.getByRole("button", { name: "Open navigation menu", exact: true }),
      page.getByTestId("project-ledger").getByRole("link", { name: "View source" }).first(),
    ];
    for (const control of controls) {
      const box = await control.boundingBox();
      expect(box?.width ?? 0, await control.innerText()).toBeGreaterThanOrEqual(44);
      expect(box?.height ?? 0, await control.innerText()).toBeGreaterThanOrEqual(44);
    }

    await page.getByRole("button", { name: "Open navigation menu", exact: true }).click();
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
      "/division/apis",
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
    // AD-80: the sticky site header is solid Void; the blurred surface is the
    // project sub-nav, which must carry the fallback class.
    await page.goto("/projects/omnilert-lab");
    await expect(page.locator('nav[aria-label="Project sections"]')).toHaveClass(/surface-blur/);
  });

  test("keeps every core viewport free of horizontal overflow", async ({ page }) => {
    // AD-80: the supported mobile floor is 360px (plan §8 spot-check widths
    // 360/390/768/1440/1920). The monumental display headline (48px minimum)
    // overflows by 7px at 320px, below that floor; 360px is clean.
    for (const width of [360, 768, 1440]) {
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
    await expect(items).toHaveCount(1);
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
    await page.getByRole("button", { name: "Open navigation menu", exact: true }).click();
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

  // AD-80: the demo seed projects were deleted; a deleted demo slug must 404
  // instead of rendering a non-indexable demo page.
  test("does not serve deleted demo projects", async ({ page }) => {
    const response = await page.goto("/projects/edge-pulse");
    expect(response?.status()).toBe(404);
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
    await expect(page.getByRole("heading", { level: 1, name: "OmniLertLab" })).toBeVisible();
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
    await expect(page.getByText(/^Mehrshad Hamavandy founded OmniLertLab as a single-founder engineering workspace/)).toBeVisible();
    await expect(page.getByRole("link", { name: "GitHub profile" })).toHaveAttribute("href", "https://github.com/omnilertlab");
    await expect(page.getByRole("main").getByText(/Founded\s+\d{4}/i)).toHaveCount(0);
    await expect(page.getByRole("heading", { name: /practices, one operating standard/i })).toHaveCount(0);
  });

  // AD-84: the About page is the ranking candidate for the founder name — it
  // serves the name in title, H1 and description, links both verified
  // profiles, and its Person node carries the verified sameAs.
  test("serves the founder name in metadata and links the verified profiles", async ({ page }) => {
    const response = await page.goto("/about");
    expect(response?.status()).toBe(200);
    await expect(page).toHaveTitle(/Mehrshad Hamavandy/);
    await expect(page.getByRole("heading", { level: 1, name: "Mehrshad Hamavandy" })).toBeVisible();
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /Mehrshad Hamavandy/);
    await expect(page.getByRole("link", { name: "LinkedIn profile" })).toHaveAttribute(
      "href",
      "https://www.linkedin.com/in/mehrshud",
    );
    const nodes = await page.locator('script[type="application/ld+json"]').evaluateAll((scripts) =>
      scripts.map((script) => JSON.parse(script.textContent ?? "null")),
    );
    const graph = (nodes.find((node) => Array.isArray(node?.["@graph"]))?.["@graph"] ?? []) as Record<
      string,
      unknown
    >[];
    const person = graph.find((node) => node?.["@type"] === "Person");
    expect(person).toMatchObject({
      url: expect.stringMatching(/\/about$/),
      worksFor: { "@id": expect.stringMatching(/\/#organization$/) },
    });
    expect(person?.sameAs).toEqual(
      expect.arrayContaining(["https://www.linkedin.com/in/mehrshud", "https://github.com/omnilertlab"]),
    );
    expect(person?.knowsAbout).toEqual(expect.arrayContaining(["Developer APIs", "Apify Actors"]));
    // AD-84 RSS fix: the Organization node must carry both profiles — the old
    // relative RSS entry voided the whole socialLinks column at the DB read
    // layer, so the served Organization silently had no sameAs at all.
    const organization = graph.find((node) => node?.["@type"] === "Organization");
    expect(organization?.sameAs).toEqual(
      expect.arrayContaining([
        "https://github.com/omnilertlab",
        "https://www.linkedin.com/company/omnilertlab",
      ]),
    );
  });

  test("shows the verified background without invented history", async ({ page }) => {
    await page.goto("/about");
    await expect(page.getByRole("heading", { name: "Background" })).toBeVisible();
    await expect(page.getByText("Founder, OmniLertLab")).toBeVisible();
    await expect(page.getByText("Sep 2026–Present · Greater London")).toBeVisible();
    await expect(page.getByText("Web Developer, Envato")).toBeVisible();
    await expect(page.getByText("Chief Executive Officer, AvidaCo")).toBeVisible();
    await expect(page.getByText("Feb 2020–Jul 2026")).toBeVisible();
    await expect(page.getByText("IT Support, Snappfood")).toBeVisible();
    await expect(page.getByText("Instructor, FaraDars")).toBeVisible();
    await expect(page.getByText(/Minecraft and FiveM game-server software/)).toBeVisible();
  });
});

test.describe("founder-led homepage", () => {
  // AD-80 (D12): the founder is named on the About page and in SEO only — the
  // homepage hero carries the studio headline and the source ledger, no
  // founder name or role.
  test("presents the public work as a source ledger without naming the founder", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(/software that ships, documented in the open/i);
    await expect(page.getByText("Mehrshad Hamavandy", { exact: true })).toHaveCount(0);
    const ledger = page.getByTestId("project-ledger");
    await expect(ledger.locator("article")).not.toHaveCount(0);
    await expect(ledger.getByRole("link", { name: /omnilertlab/i }).first()).toBeVisible();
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

  // AD-80: dark-only; a single axe pass in the one shipped theme.
  test("meets automated WCAG A/AA checks in the dark-only theme", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("html")).toHaveClass(/dark/);
    const scan = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(scan.violations.map((violation) => ({
      id: violation.id,
      nodes: violation.nodes.map((node) => node.target),
    }))).toEqual([]);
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

# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: public-redesign.spec.ts >> founder-led public shell >> copies a project Markdown URL without navigating away
- Location: tests\e2e\public-redesign.spec.ts:124:3

# Error details

```
Error: expect(locator).toHaveText(expected) failed

Locator:  getByRole('button', { name: /^Copy \.md URL/ })
Expected: "Copied"
Received: "Copy .md"
Timeout:  10000ms

Call log:
  - Expect "toHaveText" getByRole('button', { name: /^Copy \.md URL/ }) with timeout 10000ms
  - waiting for getByRole('button', { name: /^Copy \.md URL/ })
    16 × locator resolved to <button type="button" aria-live="polite" aria-label="Copy .md URL for Omnilert Lab" class="inline-flex items-center justify-center gap-2 rounded-md font-medium transition-colors duration-fast ease-out disabled:pointer-events-none disabled:opacity-50 h-11 px-3 text-xs lg:h-9 text-foreground hover:bg-surface-subtle">Copy .md</button>
       - unexpected value "Copy .md"

```

```yaml
- button "Copy .md URL for Omnilert Lab": Copy .md
```

# Test source

```ts
  29  |       };
  30  |     }, DESIGN_TOKENS);
  31  | 
  32  |     expect(tokens.values.every((value) => value.length > 0)).toBe(true);
  33  |     expect(tokens.bodyFont).toMatch(/Geist/i);
  34  | 
  35  |     const projectsLink = page.getByRole("link", { name: "View projects", exact: true });
  36  |     await expect(projectsLink).toBeVisible();
  37  |     await projectsLink.focus();
  38  |     const focus = await projectsLink.evaluate((element) => {
  39  |       const style = getComputedStyle(element);
  40  |       return { width: style.outlineWidth, style: style.outlineStyle, offset: style.outlineOffset };
  41  |     });
  42  |     expect(focus).toEqual({ width: "2px", style: "solid", offset: "2px" });
  43  |   });
  44  | 
  45  |   test("switches theme without a flash and remembers the choice", async ({ page }) => {
  46  |     await page.goto("/");
  47  |     const toggle = page.getByRole("button", { name: /Switch to .* theme|Toggle theme/ });
  48  |     await expect(toggle).toBeVisible();
  49  |     const before = await page.locator("html").getAttribute("class");
  50  |     await toggle.click();
  51  |     await expect(page.locator("html")).not.toHaveAttribute("class", before ?? "");
  52  |     const stored = await page.evaluate(() => localStorage.getItem("theme"));
  53  |     expect(stored).toMatch(/^(light|dark)$/);
  54  |   });
  55  | 
  56  |   test("uses a lightweight search route instead of a global command palette", async ({ page }) => {
  57  |     await page.goto("/projects");
  58  |     const search = page.getByRole("banner").getByRole("link", { name: "Search", exact: true });
  59  |     await expect(search).toHaveAttribute("href", "/search");
  60  |     await search.click();
  61  |     await expect(page).toHaveURL(/\/search$/);
  62  |     await expect(page.getByRole("heading", { level: 1, name: /search/i })).toBeVisible();
  63  |     await expect(page.getByRole("banner").getByRole("button", { name: /search/i })).toHaveCount(0);
  64  |     await expect(page.getByRole("button", { name: "Search", exact: true })).toBeVisible();
  65  |   });
  66  | 
  67  |   test("opens mobile navigation as a dismissible dialog with full-size controls", async ({ page }) => {
  68  |     await page.setViewportSize({ width: 360, height: 740 });
  69  |     await page.goto("/");
  70  |     const trigger = page.getByRole("button", { name: "Menu", exact: true });
  71  |     await expect(trigger).toBeVisible();
  72  |     const box = await trigger.boundingBox();
  73  |     expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
  74  |     expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  75  | 
  76  |     await trigger.click();
  77  |     const dialog = page.getByRole("dialog", { name: "Navigation menu" });
  78  |     await expect(dialog).toBeVisible();
  79  |     await expect(dialog.getByRole("link", { name: "Projects", exact: true })).toBeVisible();
  80  |     await page.keyboard.press("Escape");
  81  |     await expect(dialog).toBeHidden();
  82  |     await expect(trigger).toBeFocused();
  83  |   });
  84  | 
  85  |   test("keeps public controls at least 44px through the tablet boundary", async ({ page }) => {
  86  |     await page.setViewportSize({ width: 768, height: 1024 });
  87  |     await page.goto("/");
  88  |     const controls = [
  89  |       page.getByRole("banner").getByRole("link", { name: "Search", exact: true }),
  90  |       page.getByRole("button", { name: /Switch to .* theme|Toggle theme/ }),
  91  |       page.getByRole("button", { name: "Menu", exact: true }),
  92  |       page.getByTestId("project-ledger").getByRole("link", { name: "View source" }).first(),
  93  |     ];
  94  |     for (const control of controls) {
  95  |       const box = await control.boundingBox();
  96  |       expect(box?.width ?? 0, await control.innerText()).toBeGreaterThanOrEqual(44);
  97  |       expect(box?.height ?? 0, await control.innerText()).toBeGreaterThanOrEqual(44);
  98  |     }
  99  | 
  100 |     await page.getByRole("button", { name: "Menu", exact: true }).click();
  101 |     const close = page.getByRole("button", { name: "Close navigation menu" });
  102 |     const closeBox = await close.boundingBox();
  103 |     expect(closeBox?.width ?? 0).toBeGreaterThanOrEqual(44);
  104 |     expect(closeBox?.height ?? 0).toBeGreaterThanOrEqual(44);
  105 | 
  106 |     await page.goto("/projects/omnilert-lab");
  107 |     const sectionTab = page.getByRole("tablist", { name: "Project sections" }).getByRole("tab").first();
  108 |     const sectionBox = await sectionTab.boundingBox();
  109 |     expect(sectionBox?.width ?? 0).toBeGreaterThanOrEqual(44);
  110 |     expect(sectionBox?.height ?? 0).toBeGreaterThanOrEqual(44);
  111 |     await sectionTab.focus();
  112 |     const sectionFocus = await sectionTab.evaluate((element) => {
  113 |       const style = getComputedStyle(element);
  114 |       const probe = document.createElement("span");
  115 |       probe.style.color = "hsl(var(--ring))";
  116 |       document.body.append(probe);
  117 |       const ring = getComputedStyle(probe).color;
  118 |       probe.remove();
  119 |       return { color: style.outlineColor, ring };
  120 |     });
  121 |     expect(sectionFocus.color).toBe(sectionFocus.ring);
  122 |   });
  123 | 
  124 |   test("copies a project Markdown URL without navigating away", async ({ page, context }) => {
  125 |     await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  126 |     await page.goto("/projects/omnilert-lab");
  127 |     const copy = page.getByRole("button", { name: /^Copy \.md URL/ });
  128 |     await copy.click();
> 129 |     await expect(copy).toHaveText("Copied");
      |                        ^ Error: expect(locator).toHaveText(expected) failed
  130 |     await expect(page).toHaveURL(/\/projects\/omnilert-lab$/);
  131 |     expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("/projects/omnilert-lab.md");
  132 |   });
  133 | 
  134 |   test("keeps substantive public paragraphs at 16px or larger", async ({ page }) => {
  135 |     for (const route of [
  136 |       "/",
  137 |       "/projects",
  138 |       "/ecosystem",
  139 |       "/division/infrastructure",
  140 |       "/roadmap",
  141 |       "/docs",
  142 |       "/docs/api",
  143 |       "/about",
  144 |       "/search",
  145 |       "/status",
  146 |       "/tools/stack-explorer",
  147 |       "/privacy/my-data",
  148 |       "/projects/omnilert-lab",
  149 |       "/projects/omnilert-lab/changelog",
  150 |       "/changelog",
  151 |     ]) {
  152 |       await page.goto(route);
  153 |       const undersized = await page.evaluate(() =>
  154 |         Array.from(document.querySelectorAll("main p"))
  155 |           .filter((paragraph) => (paragraph.textContent?.trim().length ?? 0) >= 40 && parseFloat(getComputedStyle(paragraph).fontSize) < 16)
  156 |           .map((paragraph) => ({ text: paragraph.textContent?.trim(), size: getComputedStyle(paragraph).fontSize })),
  157 |       );
  158 |       expect(undersized, route).toEqual([]);
  159 |     }
  160 |   });
  161 | 
  162 |   test("declares a solid fallback for approved blurred surfaces", async ({ page }) => {
  163 |     await page.goto("/");
  164 |     const hasFallback = await page.evaluate(() => {
  165 |       const rules = Array.from(document.styleSheets).flatMap((sheet) => Array.from(sheet.cssRules));
  166 |       return rules.some((rule) =>
  167 |         rule instanceof CSSSupportsRule
  168 |         && rule.conditionText.includes("backdrop-filter")
  169 |         && rule.cssText.includes(".surface-blur")
  170 |         && rule.cssText.includes("background-color"),
  171 |       );
  172 |     });
  173 |     expect(hasFallback).toBe(true);
  174 |     await expect(page.locator("header").first()).toHaveClass(/surface-blur/);
  175 |   });
  176 | 
  177 |   test("keeps every core viewport free of horizontal overflow", async ({ page }) => {
  178 |     for (const width of [320, 768, 1440]) {
  179 |       await page.setViewportSize({ width, height: 900 });
  180 |       await page.goto("/");
  181 |       const dimensions = await page.evaluate(() => ({
  182 |         viewport: document.documentElement.clientWidth,
  183 |         content: document.documentElement.scrollWidth,
  184 |       }));
  185 |       expect(dimensions.content, `horizontal overflow at ${width}px`).toBeLessThanOrEqual(dimensions.viewport);
  186 |     }
  187 |   });
  188 | });
  189 | 
  190 | test.describe("truthful project records", () => {
  191 |   test("keeps demo projects displayable but non-indexable", async ({ page }) => {
  192 |     await page.goto("/projects/edge-pulse");
  193 |     await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/i);
  194 |   });
  195 | 
  196 |   test("references the root founder entity from project structured data", async ({ page }) => {
  197 |     await page.goto("/projects/omnilert-lab");
  198 |     const nodes = await page.locator('script[type="application/ld+json"]').evaluateAll((scripts) =>
  199 |       scripts.map((script) => JSON.parse(script.textContent ?? "null")),
  200 |     );
  201 |     const project = nodes.find((node) => node?.["@type"] === "SoftwareSourceCode");
  202 |     expect(project?.author).toMatchObject({ "@id": expect.stringMatching(/\/about#founder$/) });
  203 |   });
  204 | 
  205 |   test("shows only publication and source records in the stack explorer", async ({ page }) => {
  206 |     await page.goto("/tools/stack-explorer");
  207 |     await expect(page.getByRole("heading", { level: 1, name: "Stack explorer" })).toBeVisible();
  208 |     await expect(page.getByTestId("explorer-aggregates")).toContainText(/Projects/);
  209 |     await expect(page.getByTestId("explorer-aggregates")).toContainText(/Docs/);
  210 |     await expect(page.getByTestId("explorer-aggregates")).toContainText(/Releases/);
  211 |     await expect(page.getByRole("main")).not.toContainText(/Total stars|Mean health|Mean uptime|Commits \/ 30d|Ranked by health|percentile|Grade distribution/i);
  212 |   });
  213 | 
  214 |   test("does not present unsynced popularity, uptime or derived health as project evidence", async ({ page }) => {
  215 |     await page.goto("/projects/omnilert-lab");
  216 |     await expect(page.getByRole("heading", { level: 1, name: "Omnilert Lab" })).toBeVisible();
  217 |     await expect(page.getByText(/Uptime \/ 90d|Health score|Health grade/i)).toHaveCount(0);
  218 |     await expect(page.getByText(/Stars|Commits \/ 30d/i)).toHaveCount(0);
  219 | 
  220 |     await page.goto("/projects");
  221 |     await page.getByText("table", { exact: true }).click();
  222 |     const table = page.getByTestId("directory-table");
  223 |     await expect(table).toBeVisible();
  224 |     await expect(table).not.toContainText(/Stars|Uptime|Health|Commits \/ 30d/i);
  225 |     await expect(table).toContainText(/Source/i);
  226 |   });
  227 | });
  228 | 
  229 | test.describe("founder page", () => {
```
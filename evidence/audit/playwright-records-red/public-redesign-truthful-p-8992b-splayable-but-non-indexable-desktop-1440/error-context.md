# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: public-redesign.spec.ts >> truthful project records >> keeps demo projects displayable but non-indexable
- Location: tests\e2e\public-redesign.spec.ts:191:3

# Error details

```
Error: expect(locator).toHaveAttribute(expected) failed

Locator: locator('meta[name="robots"]')
Expected pattern: /noindex/i
Error: strict mode violation: locator('meta[name="robots"]') resolved to 2 elements:
    1) <meta name="robots" content="index, follow"/> aka locator('meta[name="robots"]').first()
    2) <meta name="robots" content="noindex"/> aka locator('meta[name="robots"]').nth(1)

Call log:
  - Expect "toHaveAttribute" locator('meta[name="robots"]') with timeout 10000ms
  - waiting for locator('meta[name="robots"]')

```

# Page snapshot

```yaml
- generic [active] [ref=e1]:
  - button "Open Next.js Dev Tools" [ref=e7] [cursor=pointer]
  - link "Skip to content" [ref=e11] [cursor=pointer]:
    - /url: "#main"
  - main [ref=e12]:
    - paragraph [ref=e13]: "404"
    - heading "This page does not exist." [level=1] [ref=e14]
    - paragraph [ref=e15]: The link may be outdated, or the project may have been unpublished.
    - generic [ref=e16]:
      - link "Back to the studio" [ref=e17] [cursor=pointer]:
        - /url: /
      - link "Browse projects" [ref=e18] [cursor=pointer]:
        - /url: /projects
  - alert [ref=e19]
```

# Test source

```ts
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
  129 |     await expect(copy).toHaveText("Copied");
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
> 193 |     await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/i);
      |                                                       ^ Error: expect(locator).toHaveAttribute(expected) failed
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
  230 |   test("attributes the work to Mehrshad Hamavandy without invented history or divisions", async ({ page }) => {
  231 |     await page.goto("/about");
  232 |     await expect(page.getByRole("heading", { level: 1, name: "Mehrshad Hamavandy" })).toBeVisible();
  233 |     await expect(page.getByText(/founded Omnilert Lab/i)).toBeVisible();
  234 |     await expect(page.getByRole("main").getByText(/Founded\s+\d{4}/i)).toHaveCount(0);
  235 |     await expect(page.getByRole("heading", { name: /practices, one operating standard/i })).toHaveCount(0);
  236 |   });
  237 | });
  238 | 
  239 | test.describe("founder-led homepage", () => {
  240 |   test("identifies Mehrshad Hamavandy and presents the public work as a source ledger", async ({ page }) => {
  241 |     await page.goto("/");
  242 |     await expect(page.getByRole("heading", { level: 1 })).toContainText(/build useful software/i);
  243 |     await expect(page.getByText("Mehrshad Hamavandy", { exact: true }).first()).toBeVisible();
  244 |     await expect(page.getByText(/Founder/i).first()).toBeVisible();
  245 |     const ledger = page.getByTestId("project-ledger");
  246 |     await expect(ledger.locator("article")).not.toHaveCount(0);
  247 |     await expect(ledger.getByRole("link", { name: /omnilert lab/i }).first()).toBeVisible();
  248 |     await expect(page.getByRole("region", { name: "Latest releases and roadmap" })).toBeVisible();
  249 |   });
  250 | 
  251 |   test("does not invent popularity, uptime, health or aggregate activity", async ({ page }) => {
  252 |     await page.goto("/");
  253 |     const ledger = page.getByTestId("project-ledger");
  254 |     await expect(ledger).not.toContainText(/Stars|Uptime|Health grade|Commits \/ 30d/i);
  255 |     await expect(page.getByRole("region", { name: "Studio pulse" })).toHaveCount(0);
  256 |     await expect(page.getByRole("region", { name: "Project showcase" })).toHaveCount(0);
  257 |     await expect(page.getByRole("region", { name: "Ecosystem preview" })).toHaveCount(0);
  258 |     await expect(page.locator(".observatory-orbit, .observatory-scan, .reveal-line")).toHaveCount(0);
  259 |   });
  260 | 
  261 |   test("does not poll public activity in the background", async ({ page }) => {
  262 |     let requests = 0;
  263 |     await page.route("**/api/pulse", async (route) => {
  264 |       requests += 1;
  265 |       await route.fulfill({ status: 304, body: "" });
  266 |     });
  267 |     await page.clock.install();
  268 |     await page.goto("/");
  269 |     await page.clock.runFor(120_000);
  270 |     expect(requests).toBe(0);
  271 |   });
  272 | 
  273 |   test("exposes verified repository links with safe external behavior", async ({ page }) => {
  274 |     await page.goto("/");
  275 |     const source = page.getByTestId("project-ledger").getByRole("link", { name: "View source" }).first();
  276 |     await expect(source).toHaveAttribute("href", /^https:\/\/github\.com\//);
  277 |     await expect(source).toHaveAttribute("target", "_blank");
  278 |     await expect(source).toHaveAttribute("rel", /noopener/);
  279 |     await expect(source).toHaveAttribute("rel", /noreferrer/);
  280 |   });
  281 | 
  282 |   test("meets automated WCAG A/AA checks in both themes", async ({ page }) => {
  283 |     await page.goto("/");
  284 |     for (const theme of ["dark", "light"]) {
  285 |       await page.evaluate((value) => localStorage.setItem("theme", value), theme);
  286 |       await page.reload();
  287 |       await expect(page.locator("html")).toHaveClass(new RegExp(theme));
  288 |       const scan = await new AxeBuilder({ page })
  289 |         .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
  290 |         .analyze();
  291 |       expect(scan.violations.map((violation) => ({
  292 |         id: violation.id,
  293 |         nodes: violation.nodes.map((node) => node.target),
```
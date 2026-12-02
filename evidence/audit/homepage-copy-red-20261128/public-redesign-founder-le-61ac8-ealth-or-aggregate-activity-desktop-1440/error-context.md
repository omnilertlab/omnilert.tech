# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: public-redesign.spec.ts >> founder-led homepage >> does not invent popularity, uptime, health or aggregate activity
- Location: tests\e2e\public-redesign.spec.ts:270:3

# Error details

```
Test timeout of 60000ms exceeded.
```

```
Error: page.goto: Test timeout of 60000ms exceeded.
Call log:
  - navigating to "http://127.0.0.1:3001/", waiting until "load"

```

# Test source

```ts
  171 |         && rule.cssText.includes("background-color"),
  172 |       );
  173 |     });
  174 |     expect(hasFallback).toBe(true);
  175 |     await expect(page.locator("header").first()).toHaveClass(/surface-blur/);
  176 |   });
  177 | 
  178 |   test("keeps every core viewport free of horizontal overflow", async ({ page }) => {
  179 |     for (const width of [320, 768, 1440]) {
  180 |       await page.setViewportSize({ width, height: 900 });
  181 |       await page.goto("/");
  182 |       const dimensions = await page.evaluate(() => ({
  183 |         viewport: document.documentElement.clientWidth,
  184 |         content: document.documentElement.scrollWidth,
  185 |       }));
  186 |       expect(dimensions.content, `horizontal overflow at ${width}px`).toBeLessThanOrEqual(dimensions.viewport);
  187 |     }
  188 |   });
  189 | });
  190 | 
  191 | test.describe("truthful project records", () => {
  192 |   test("provides a rendered social image for the site and project pages", async ({ page }) => {
  193 |     await page.goto("/");
  194 |     const rootImage = page.locator('meta[property="og:image"]').first();
  195 |     await expect(rootImage).toHaveAttribute("content", /opengraph-image/);
  196 |     const rootResponse = await page.request.get(new URL(await rootImage.getAttribute("content") ?? "/", page.url()).toString());
  197 |     expect(rootResponse.status()).toBe(200);
  198 |     expect(rootResponse.headers()["content-type"]).toContain("image/png");
  199 | 
  200 |     await page.goto("/projects/omnilert-lab");
  201 |     const projectImage = page.locator('meta[property="og:image"]').first();
  202 |     await expect(projectImage).toHaveAttribute("content", /opengraph-image/);
  203 |     const projectResponse = await page.request.get(new URL(await projectImage.getAttribute("content") ?? "/", page.url()).toString());
  204 |     expect(projectResponse.status()).toBe(200);
  205 |     expect(projectResponse.headers()["content-type"]).toContain("image/png");
  206 |   });
  207 | 
  208 |   test("keeps demo projects displayable but non-indexable", async ({ page }) => {
  209 |     await page.goto("/projects/edge-pulse");
  210 |     await expect(page.getByRole("heading", { level: 1, name: "Edge Pulse" })).toBeVisible();
  211 |     await expect(page.locator('meta[name="robots"]')).toHaveCount(1);
  212 |     await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/i);
  213 |   });
  214 | 
  215 |   test("references the root founder entity from project structured data", async ({ page }) => {
  216 |     await page.goto("/projects/omnilert-lab");
  217 |     const nodes = await page.locator('script[type="application/ld+json"]').evaluateAll((scripts) =>
  218 |       scripts.map((script) => JSON.parse(script.textContent ?? "null")),
  219 |     );
  220 |     const project = nodes.find((node) => node?.["@type"] === "SoftwareSourceCode");
  221 |     expect(project?.author).toMatchObject({ "@id": expect.stringMatching(/\/about#founder$/) });
  222 |   });
  223 | 
  224 |   test("shows only publication and source records in the stack explorer", async ({ page }) => {
  225 |     await page.goto("/tools/stack-explorer");
  226 |     await expect(page.getByRole("heading", { level: 1, name: "Stack explorer" })).toBeVisible();
  227 |     await expect(page.getByTestId("explorer-aggregates")).toContainText(/Projects/);
  228 |     await expect(page.getByTestId("explorer-aggregates")).toContainText(/Published docs/);
  229 |     await expect(page.getByTestId("explorer-aggregates")).toContainText(/Releases/);
  230 |     await expect(page.getByRole("main")).not.toContainText(/Total stars|Mean health|Mean uptime|Commits \/ 30d|Ranked by health|percentile|Grade distribution/i);
  231 |   });
  232 | 
  233 |   test("does not present unsynced popularity, uptime or derived health as project evidence", async ({ page }) => {
  234 |     await page.goto("/projects/omnilert-lab");
  235 |     await expect(page.getByRole("heading", { level: 1, name: "Omnilert Lab" })).toBeVisible();
  236 |     await expect(page.getByText(/Uptime \/ 90d|Health score|Health grade/i)).toHaveCount(0);
  237 |     await expect(page.getByText(/Stars|Commits \/ 30d/i)).toHaveCount(0);
  238 | 
  239 |     await page.goto("/projects");
  240 |     await page.getByText("table", { exact: true }).click();
  241 |     const table = page.getByTestId("directory-table");
  242 |     await expect(table).toBeVisible();
  243 |     await expect(table).not.toContainText(/Stars|Uptime|Health|Commits \/ 30d/i);
  244 |     await expect(table).toContainText(/Source/i);
  245 |   });
  246 | });
  247 | 
  248 | test.describe("founder page", () => {
  249 |   test("attributes the work to Mehrshad Hamavandy without invented history or divisions", async ({ page }) => {
  250 |     await page.goto("/about");
  251 |     await expect(page.getByRole("heading", { level: 1, name: "Mehrshad Hamavandy" })).toBeVisible();
  252 |     await expect(page.getByText(/founded Omnilert Lab/i)).toBeVisible();
  253 |     await expect(page.getByRole("main").getByText(/Founded\s+\d{4}/i)).toHaveCount(0);
  254 |     await expect(page.getByRole("heading", { name: /practices, one operating standard/i })).toHaveCount(0);
  255 |   });
  256 | });
  257 | 
  258 | test.describe("founder-led homepage", () => {
  259 |   test("identifies Mehrshad Hamavandy and presents the public work as a source ledger", async ({ page }) => {
  260 |     await page.goto("/");
  261 |     await expect(page.getByRole("heading", { level: 1 })).toContainText(/build useful software/i);
  262 |     await expect(page.getByText("Mehrshad Hamavandy", { exact: true }).first()).toBeVisible();
  263 |     await expect(page.getByText(/Founder/i).first()).toBeVisible();
  264 |     const ledger = page.getByTestId("project-ledger");
  265 |     await expect(ledger.locator("article")).not.toHaveCount(0);
  266 |     await expect(ledger.getByRole("link", { name: /omnilert lab/i }).first()).toBeVisible();
  267 |     await expect(page.getByRole("region", { name: "Latest releases and roadmap" })).toBeVisible();
  268 |   });
  269 | 
  270 |   test("does not invent popularity, uptime, health or aggregate activity", async ({ page }) => {
> 271 |     await page.goto("/");
      |                ^ Error: page.goto: Test timeout of 60000ms exceeded.
  272 |     const ledger = page.getByTestId("project-ledger");
  273 |     await expect(ledger).not.toContainText(/Stars|Uptime|Health grade|Commits \/ 30d/i);
  274 |     await expect(page.getByRole("main")).not.toContainText(/inflated|simulated|fictional/i);
  275 |     await expect(page.getByRole("region", { name: "Studio pulse" })).toHaveCount(0);
  276 |     await expect(page.getByRole("region", { name: "Project showcase" })).toHaveCount(0);
  277 |     await expect(page.getByRole("region", { name: "Ecosystem preview" })).toHaveCount(0);
  278 |     await expect(page.locator(".observatory-orbit, .observatory-scan, .reveal-line")).toHaveCount(0);
  279 |   });
  280 | 
  281 |   test("does not poll public activity in the background", async ({ page }) => {
  282 |     let requests = 0;
  283 |     await page.route("**/api/pulse", async (route) => {
  284 |       requests += 1;
  285 |       await route.fulfill({ status: 304, body: "" });
  286 |     });
  287 |     await page.clock.install();
  288 |     await page.goto("/");
  289 |     await page.clock.runFor(120_000);
  290 |     expect(requests).toBe(0);
  291 |   });
  292 | 
  293 |   test("exposes verified repository links with safe external behavior", async ({ page }) => {
  294 |     await page.goto("/");
  295 |     const source = page.getByTestId("project-ledger").getByRole("link", { name: "View source" }).first();
  296 |     await expect(source).toHaveAttribute("href", /^https:\/\/github\.com\//);
  297 |     await expect(source).toHaveAttribute("target", "_blank");
  298 |     await expect(source).toHaveAttribute("rel", /noopener/);
  299 |     await expect(source).toHaveAttribute("rel", /noreferrer/);
  300 |   });
  301 | 
  302 |   test("meets automated WCAG A/AA checks in both themes", async ({ page }) => {
  303 |     await page.goto("/");
  304 |     for (const theme of ["dark", "light"]) {
  305 |       await page.evaluate((value) => localStorage.setItem("theme", value), theme);
  306 |       await page.reload();
  307 |       await expect(page.locator("html")).toHaveClass(new RegExp(theme));
  308 |       const scan = await new AxeBuilder({ page })
  309 |         .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
  310 |         .analyze();
  311 |       expect(scan.violations.map((violation) => ({
  312 |         id: violation.id,
  313 |         nodes: violation.nodes.map((node) => node.target),
  314 |       }))).toEqual([]);
  315 |     }
  316 |   });
  317 | 
  318 |   test("respects reduced motion without decorative homepage animation", async ({ page }) => {
  319 |     await page.emulateMedia({ reducedMotion: "reduce" });
  320 |     await page.goto("/");
  321 |     const animated = await page.locator("main *").evaluateAll((elements) =>
  322 |       elements.filter((element) => parseFloat(getComputedStyle(element).animationDuration) > 0).length,
  323 |     );
  324 |     expect(animated).toBe(0);
  325 |   });
  326 | });
  327 | 
```
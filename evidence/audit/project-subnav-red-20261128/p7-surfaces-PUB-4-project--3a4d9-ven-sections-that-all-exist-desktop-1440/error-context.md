# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: p7-surfaces.spec.ts >> PUB-4: project landing page sections >> the sub-nav offers seven sections that all exist
- Location: tests\e2e\p7-surfaces.spec.ts:278:3

# Error details

```
Error: every advertised section must exist

expect(received).toEqual(expected) // deep equality

- Expected  - 1
+ Received  + 4

- Array []
+ Array [
+   "docs",
+   "releases",
+ ]
```

# Page snapshot

```yaml
- generic [active] [ref=e1]:
  - link "Skip to content" [ref=e2] [cursor=pointer]:
    - /url: "#main"
  - banner [ref=e3]:
    - generic [ref=e4]:
      - link "Omnilert home" [ref=e5] [cursor=pointer]:
        - /url: /
        - generic [ref=e7]: Omnilert
      - navigation "Primary" [ref=e8]:
        - link "Projects" [ref=e9] [cursor=pointer]:
          - /url: /projects
        - link "Roadmap" [ref=e10] [cursor=pointer]:
          - /url: /roadmap
        - link "Docs" [ref=e11] [cursor=pointer]:
          - /url: /docs
        - link "About" [ref=e12] [cursor=pointer]:
          - /url: /about
      - generic [ref=e13]:
        - link "Search" [ref=e14] [cursor=pointer]:
          - /url: /search
        - button "Switch to light theme" [ref=e15] [cursor=pointer]
  - main [ref=e22]:
    - generic [ref=e24]:
      - navigation "Breadcrumb" [ref=e25]:
        - list [ref=e26]:
          - listitem [ref=e27]:
            - link "Home" [ref=e28] [cursor=pointer]:
              - /url: /
          - listitem [aria-hidden] [ref=e29]: /
          - listitem [ref=e30]:
            - link "Projects" [ref=e31] [cursor=pointer]:
              - /url: /projects
          - listitem [aria-hidden] [ref=e32]: /
          - listitem [ref=e33]: Omnilert Lab
      - generic [ref=e35]:
        - paragraph [ref=e36]: Product & Interfaces
        - heading "Omnilert Lab" [level=1] [ref=e37]
        - paragraph [ref=e38]: A production-minded publishing and engineering platform, built in the open
        - generic [ref=e39]:
          - generic [ref=e40]: In development
          - button "Copy .md URL for Omnilert Lab" [ref=e46] [cursor=pointer]: Copy .md
          - link "Repository" [ref=e47] [cursor=pointer]:
            - /url: https://github.com/omnilertlab/omnilertlab
          - link "Read the case study" [ref=e48] [cursor=pointer]:
            - /url: /projects/omnilert-lab
      - paragraph [ref=e49]: Repository linked. Sync this project before publishing GitHub activity metrics.
      - generic [ref=e50]:
        - generic [ref=e51]:
          - term [ref=e52]: Published docs
          - definition [ref=e53]: "0"
        - generic [ref=e54]:
          - term [ref=e55]: Published releases
          - definition [ref=e56]: "0"
        - generic [ref=e57]:
          - term [ref=e58]: Record updated
          - definition [ref=e59]: 2026-11-28
    - generic [ref=e60]:
      - navigation "Project sections" [ref=e61]:
        - tablist "Project sections" [ref=e62]:
          - tab "Overview" [selected] [ref=e63] [cursor=pointer]
          - tab "Architecture" [ref=e64] [cursor=pointer]
          - tab "Demo" [ref=e65] [cursor=pointer]
          - tab "Docs" [ref=e66] [cursor=pointer]
          - tab "Roadmap" [ref=e67] [cursor=pointer]
          - tab "Releases" [ref=e68] [cursor=pointer]
          - tab "Ecosystem" [ref=e69] [cursor=pointer]
      - generic [ref=e72]:
        - generic [ref=e73]:
          - generic [ref=e75]:
            - heading [level=2] [ref=e76]:
              - link "The platform" [ref=e77] [cursor=pointer]:
                - /url: "#the-platform"
            - paragraph [ref=e78]: Omnilert Lab is both the name of this engineering workspace and the software that powers it. This repository contains the public site, the authenticated editing console and the service layer beneath them.
            - heading [level=2] [ref=e79]:
              - link "What is implemented" [ref=e80] [cursor=pointer]:
                - /url: "#what-is-implemented"
            - list [ref=e81]:
              - listitem [ref=e82]:
                - strong [ref=e83]: A real content model.
                - text: Projects, documentation, releases and roadmap entries are stored in LibSQL through Drizzle. Public reads are separated from private drafts.
              - listitem [ref=e84]:
                - strong [ref=e85]: A reviewed source workflow.
                - text: GitHub repositories can be discovered and imported as drafts. Publication remains a deliberate human action.
              - listitem [ref=e86]:
                - strong [ref=e87]: Accessible public surfaces.
                - text: Keyboard navigation, visible focus, semantic landmarks, reduced-motion behavior and automated WCAG checks are part of the delivery pipeline.
              - listitem [ref=e88]:
                - strong [ref=e89]: Operational boundaries.
                - text: Strict Content Security Policy, validated API input, audit history, rate limits and explicit local drivers keep a fresh installation usable without external credentials.
            - heading [level=2] [ref=e90]:
              - link "What is not claimed" [ref=e91] [cursor=pointer]:
                - /url: "#what-is-not-claimed"
            - paragraph [ref=e92]: Repository popularity, uptime, customer outcomes and release history are only shown when real evidence has been imported. Empty metrics stay empty rather than becoming marketing copy.
          - generic [ref=e93]:
            - heading "Architecture" [level=2] [ref=e94]
            - paragraph [ref=e95]: Server-rendered public reads, validated service writes and a reviewed GitHub import boundary.
            - img "Architecture of Omnilert Lab" [ref=e97]:
              - generic [ref=e98]: server reads
              - generic [ref=e100]: validated writes
              - generic [ref=e101]: revisioned data
              - generic [ref=e103]: reviewed drafts
              - generic [ref=e105]: Public site
              - generic [ref=e107]: Admin console
              - generic [ref=e109]: Github sync
              - generic [ref=e111]: Services
              - generic [ref=e113]: Libsql
            - table [ref=e114]:
              - caption [ref=e115]: "Companion table for the diagram above: every component and every connection it draws."
              - rowgroup [ref=e116]:
                - row [ref=e117]:
                  - columnheader "Component" [ref=e118]
                  - columnheader "Column" [ref=e119]
                  - columnheader "Connections" [ref=e120]
              - rowgroup [ref=e121]:
                - row [ref=e122]:
                  - rowheader "Public site" [ref=e123]
                  - cell "1" [ref=e124]
                  - cell "this → services (server reads)" [ref=e125]
                - row [ref=e126]:
                  - rowheader "Admin console" [ref=e127]
                  - cell "1" [ref=e128]
                  - cell "this → services (validated writes)" [ref=e129]
                - row [ref=e130]:
                  - rowheader "Github sync" [ref=e131]
                  - cell "1" [ref=e132]
                  - cell "this → services (reviewed drafts)" [ref=e133]
                - row [ref=e134]:
                  - rowheader "Services" [ref=e135]
                  - cell "2" [ref=e136]
                  - cell "public-site → this (server reads); admin-console → this (validated writes); github-sync → this (reviewed drafts); this → libsql (revisioned data)" [ref=e137]
                - row [ref=e138]:
                  - rowheader "Libsql" [ref=e139]
                  - cell "3" [ref=e140]
                  - cell "services → this (revisioned data)" [ref=e141]
          - generic [ref=e142]:
            - heading "Demo" [level=2] [ref=e143]
            - paragraph [ref=e144]: No interactive demo recorded for this project.
        - complementary [ref=e145]:
          - heading "Stack" [level=2] [ref=e146]
          - list [ref=e147]:
            - listitem [ref=e148]: Next.js
            - listitem [ref=e149]: React
            - listitem [ref=e150]: TypeScript
            - listitem [ref=e151]: Tailwind CSS
            - listitem [ref=e152]: Drizzle ORM
            - listitem [ref=e153]: LibSQL
          - generic [ref=e154]:
            - heading "Roadmap" [level=2] [ref=e155]
            - paragraph [ref=e156]: No roadmap items currently planned.
          - generic [ref=e157]:
            - heading "Ecosystem" [level=2] [ref=e158]
            - paragraph [ref=e159]: No ecosystem dependencies or related projects recorded.
  - contentinfo [ref=e160]:
    - generic [ref=e161]:
      - generic [ref=e162]:
        - generic [ref=e163]:
          - paragraph [ref=e164]: Omnilert
          - paragraph [ref=e165]: Software by Mehrshad Hamavandy, built in the open with clear engineering decisions.
          - paragraph [ref=e166]: Founded and built by Mehrshad Hamavandy.
          - generic "Configuration healthy" [ref=e168]: Local workspace
        - generic [ref=e173]:
          - navigation "Explore" [ref=e174]:
            - paragraph [ref=e175]: Explore
            - list [ref=e176]:
              - listitem [ref=e177]:
                - link "Projects" [ref=e178] [cursor=pointer]:
                  - /url: /projects
              - listitem [ref=e179]:
                - link "Roadmap" [ref=e180] [cursor=pointer]:
                  - /url: /roadmap
              - listitem [ref=e181]:
                - link "Documentation" [ref=e182] [cursor=pointer]:
                  - /url: /docs
              - listitem [ref=e183]:
                - link "About Mehrshad" [ref=e184] [cursor=pointer]:
                  - /url: /about
          - navigation "Engineering" [ref=e185]:
            - paragraph [ref=e186]: Engineering
            - list [ref=e187]:
              - listitem [ref=e188]:
                - link "Changelog" [ref=e189] [cursor=pointer]:
                  - /url: /changelog
              - listitem [ref=e190]:
                - link "System status" [ref=e191] [cursor=pointer]:
                  - /url: /status
              - listitem [ref=e192]:
                - link "Stack explorer" [ref=e193] [cursor=pointer]:
                  - /url: /tools/stack-explorer
              - listitem [ref=e194]:
                - link "Search" [ref=e195] [cursor=pointer]:
                  - /url: /search
          - navigation "Trust" [ref=e196]:
            - paragraph [ref=e197]: Trust
            - list [ref=e198]:
              - listitem [ref=e199]:
                - link "Disclosures" [ref=e200] [cursor=pointer]:
                  - /url: /disclosures
              - listitem [ref=e201]:
                - link "Privacy" [ref=e202] [cursor=pointer]:
                  - /url: /privacy
              - listitem [ref=e203]:
                - link "Accessibility" [ref=e204] [cursor=pointer]:
                  - /url: /accessibility
              - listitem [ref=e205]:
                - link "Terms" [ref=e206] [cursor=pointer]:
                  - /url: /terms
      - generic [ref=e207]:
        - paragraph [ref=e208]: © 2026 Omnilert. All rights reserved.
        - paragraph [ref=e209]: omnilert.tech
  - button "Open Next.js Dev Tools" [ref=e215] [cursor=pointer]
  - alert [ref=e219]
```

# Test source

```ts
  198 | 
  199 | test.describe("PRIV-4: public data requests", () => {
  200 |   for (const action of ["export", "erase"] as const) {
  201 |     test("requests " + action + " through a validated email form", async ({ page }) => {
  202 |       const requests: Array<{ method: string; body: unknown }> = [];
  203 |       await page.route("**/api/waitlist/data", async (route) => {
  204 |         requests.push({ method: route.request().method(), body: route.request().postDataJSON() });
  205 |         await route.fulfill({
  206 |           status: 202,
  207 |           contentType: "application/json",
  208 |           body: JSON.stringify({ ok: true, status: "sent" }),
  209 |         });
  210 |       });
  211 |       await page.goto("/privacy/my-data");
  212 |       const form = page.getByRole("form", { name: "Request data " + action });
  213 |       const email = form.getByRole("textbox", { name: "Email address" });
  214 |       await email.fill("not-an-email");
  215 |       await form.getByRole("button", { name: action === "export" ? "Request export" : "Request erasure" }).click();
  216 |       expect(requests).toHaveLength(0);
  217 |       expect(await email.evaluate((element) => (element as HTMLInputElement).validity.valid)).toBe(false);
  218 | 
  219 |       await email.fill("reader@example.test");
  220 |       await form.getByRole("button", { name: action === "export" ? "Request export" : "Request erasure" }).click();
  221 |       await expect(form.getByRole("status")).toContainText("confirmation link has been emailed");
  222 |       expect(requests).toEqual([{ method: "POST", body: { email: "reader@example.test", action } }]);
  223 |       await expect(page).toHaveURL(/\/privacy\/my-data$/);
  224 |     });
  225 |   }
  226 | 
  227 |   test("confirms erasure with DELETE and removes the token from the address bar", async ({ page }) => {
  228 |     let requests = 0;
  229 |     await page.route("**/api/waitlist/data?token=**", async (route) => {
  230 |       requests += 1;
  231 |       expect(route.request().method()).toBe("DELETE");
  232 |       await route.fulfill({
  233 |         status: 200,
  234 |         contentType: "application/json",
  235 |         body: JSON.stringify({ ok: true, erased: 1, unsubscribed: 0 }),
  236 |       });
  237 |     });
  238 |     const token = "erase-token-that-is-long-enough";
  239 |     await page.goto("/privacy/my-data?confirm=erase&token=" + token);
  240 |     const panel = page.getByRole("region", { name: "Confirm data erasure" });
  241 |     await expect(panel).toBeVisible();
  242 |     await expect(panel).toContainText("cannot be undone");
  243 |     const accessibility = await new AxeBuilder({ page })
  244 |       .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
  245 |       .analyze();
  246 |     expect(accessibility.violations.map((violation) => ({
  247 |       id: violation.id,
  248 |       nodes: violation.nodes.map((node) => node.target),
  249 |     }))).toEqual([]);
  250 |     expect(requests).toBe(0);
  251 | 
  252 |     await panel.getByRole("button", { name: "Permanently delete my data" }).click();
  253 |     await expect(panel.getByRole("status")).toHaveText("Your waitlist data has been deleted.");
  254 |     expect(requests).toBe(1);
  255 |     await expect(page).toHaveURL(/\/privacy\/my-data$/);
  256 |   });
  257 | });
  258 | 
  259 | test.describe("PUB-8: stack explorer filters", () => {
  260 |   test("gives compact facet checkboxes visible focus and full-size targets", async ({ page }) => {
  261 |     await page.setViewportSize({ width: 768, height: 1024 });
  262 |     await page.goto("/tools/stack-explorer");
  263 |     const checkbox = page.getByRole("checkbox").first();
  264 |     const label = checkbox.locator("..");
  265 |     await checkbox.focus();
  266 | 
  267 |     const box = await label.boundingBox();
  268 |     expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  269 |     const focus = await label.evaluate((element) => {
  270 |       const style = getComputedStyle(element);
  271 |       return { style: style.outlineStyle, width: style.outlineWidth, offset: style.outlineOffset };
  272 |     });
  273 |     expect(focus).toEqual({ style: "solid", width: "2px", offset: "2px" });
  274 |   });
  275 | });
  276 | 
  277 | test.describe("PUB-4: project landing page sections", () => {
  278 |   test("the sub-nav offers seven sections that all exist", async ({ page }) => {
  279 |     await page.goto("/projects/omnilert-lab");
  280 | 
  281 |     const subnav = page.locator('nav[aria-label="Project sections"]');
  282 |     await expect(subnav).toBeVisible();
  283 |     const labels = await subnav.locator('a[role="tab"]').allTextContents();
  284 |     expect(labels.map((label) => label.trim())).toEqual([
  285 |       "Overview",
  286 |       "Architecture",
  287 |       "Demo",
  288 |       "Docs",
  289 |       "Roadmap",
  290 |       "Releases",
  291 |       "Ecosystem",
  292 |     ]);
  293 | 
  294 |     const missingSections: string[] = [];
  295 |     for (const id of ["overview", "architecture", "demo", "docs", "roadmap", "releases", "ecosystem"]) {
  296 |       if (await page.locator("#" + id).count() !== 1) missingSections.push(id);
  297 |     }
> 298 |     expect(missingSections, "every advertised section must exist").toEqual([]);
      |                                                                    ^ Error: every advertised section must exist
  299 |   });
  300 | 
  301 |   test("the sub-nav moves with the arrow keys", async ({ page }) => {
  302 |     await page.goto("/projects/omnilert-lab");
  303 | 
  304 |     const tabs = page.locator('nav[aria-label="Project sections"] a[role="tab"]');
  305 |     await tabs.first().focus();
  306 |     await page.keyboard.press("ArrowRight");
  307 |     await expect(tabs.nth(1)).toBeFocused();
  308 |     await page.keyboard.press("End");
  309 |     await expect(tabs.last()).toBeFocused();
  310 |     await page.keyboard.press("Home");
  311 |     await expect(tabs.first()).toBeFocused();
  312 |   });
  313 | 
  314 |   test("keeps the sub-nav below the sticky header and clears anchored sections", async ({ page }) => {
  315 |     await page.goto("/projects/omnilert-lab");
  316 |     const header = page.locator("header").first();
  317 |     const subnav = page.locator('nav[aria-label="Project sections"]');
  318 |     await page.locator("#architecture").evaluate((element) => {
  319 |       window.scrollTo(0, element.getBoundingClientRect().top + window.scrollY - 240);
  320 |     });
  321 | 
  322 |     await expect.poll(async () => {
  323 |       const headerBox = await header.boundingBox();
  324 |       const navBox = await subnav.boundingBox();
  325 |       return Math.round((navBox?.y ?? 0) - ((headerBox?.y ?? 0) + (headerBox?.height ?? 0)));
  326 |     }).toBeGreaterThanOrEqual(0);
  327 |     const navBox = await subnav.boundingBox();
  328 |     expect(navBox?.y ?? 9999).toBeLessThanOrEqual(136);
  329 | 
  330 |     await subnav.getByRole("tab", { name: "Architecture" }).click();
  331 |     await expect(page).toHaveURL(/#architecture$/);
  332 |     await expect.poll(async () => {
  333 |       const sectionBox = await page.locator("#architecture").boundingBox();
  334 |       const stickyBox = await subnav.boundingBox();
  335 |       return Math.round((sectionBox?.y ?? 0) - (stickyBox?.y ?? 0) + (stickyBox?.height ?? 0));
  336 |     }).toBeGreaterThanOrEqual(0);
  337 |   });
  338 | 
  339 |   test("the architecture diagram is paired with a companion table", async ({ page }) => {
  340 |     await page.goto("/projects");
  341 |     const href = await page.locator('a[href^="/projects/"]').first().getAttribute("href");
  342 |     await page.goto(href ?? "/projects");
  343 | 
  344 |     const diagram = page.getByTestId("architecture-diagram");
  345 |     await expect(diagram).toBeVisible();
  346 |     await expect(diagram.locator("svg")).toBeVisible();
  347 | 
  348 |     const table = page.getByTestId("architecture-table");
  349 |     await expect(table).toBeVisible();
  350 |     await expect(table.locator("caption")).toContainText("Companion table");
  351 |     expect(await table.locator("tbody tr").count()).toBeGreaterThan(0);
  352 |   });
  353 | 
  354 |   test("reports an absent demo instead of inventing one", async ({ page }) => {
  355 |     await page.goto("/projects/omnilert-lab");
  356 |     await expect(page.getByText("No interactive demo recorded")).toBeVisible();
  357 |     await expect(page.getByTestId("demo-runner")).toHaveCount(0);
  358 |     await expect(page.getByText("Time-travel query")).toHaveCount(0);
  359 |     await expect(page.getByText("Configure a scorer")).toHaveCount(0);
  360 |   });
  361 | });
  362 | 
  363 | test.describe("PUB-13: the status page shows measured blocks", () => {
  364 |   test("renders components and says which claims are unmeasured", async ({ page }) => {
  365 |     await page.goto("/status");
  366 |     await expect(page.getByTestId("status-components")).toBeVisible();
  367 | 
  368 |     const components = page.getByTestId("status-components");
  369 |     await expect(components.getByText("Database")).toBeVisible();
  370 |     await expect(components.getByText("Key-value store")).toBeVisible();
  371 |     await expect(components.getByText("Blob storage")).toBeVisible();
  372 |     await expect(components.getByText("GitHub sync")).toBeVisible();
  373 |     await expect(components.getByText("Not configured").first()).toBeVisible();
  374 | 
  375 |     // The GitHub block must never render an operational badge.
  376 |     const githubRow = components.locator("li", { hasText: "GitHub sync" });
  377 |     await expect(githubRow.getByText("Operational")).toHaveCount(0);
  378 |     await expect(githubRow).toContainText("never polls GitHub");
  379 |   });
  380 | 
  381 |   test("explains an empty ledger instead of drawing a perfect record", async ({ page }) => {
  382 |     await page.goto("/status");
  383 |     const uptimeEmpty = page.getByTestId("uptime-unavailable");
  384 |     const bars = page.getByTestId("uptime-bars");
  385 |     // Either a real recorded history or an honest "not instrumented" sentence.
  386 |     const hasBars = (await bars.count()) > 0;
  387 |     if (hasBars) {
  388 |       expect(await bars.locator("li").count()).toBe(90);
  389 |     } else {
  390 |       await expect(uptimeEmpty).toBeVisible();
  391 |       await expect(uptimeEmpty).toContainText("Not instrumented");
  392 |     }
  393 |   });
  394 | });
```
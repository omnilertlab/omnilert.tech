# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: public-redesign.spec.ts >> truthful project records >> references the root founder entity from project structured data
- Location: tests\e2e\public-redesign.spec.ts:196:3

# Error details

```
Error: expect(received).toMatchObject(expected)

- Expected  - 1
+ Received  + 3

  Object {
-   "@id": StringMatching /\/about#founder$/,
+   "@type": "Person",
+   "name": "Mehrshad Hamavandy",
+   "url": "https://github.com/omnilertlab",
  }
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
  193 |     await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/i);
  194 |   });
  195 | 
  196 |   test("references the root founder entity from project structured data", async ({ page }) => {
  197 |     await page.goto("/projects/omnilert-lab");
  198 |     const nodes = await page.locator('script[type="application/ld+json"]').evaluateAll((scripts) =>
  199 |       scripts.map((script) => JSON.parse(script.textContent ?? "null")),
  200 |     );
  201 |     const project = nodes.find((node) => node?.["@type"] === "SoftwareSourceCode");
> 202 |     expect(project?.author).toMatchObject({ "@id": expect.stringMatching(/\/about#founder$/) });
      |                             ^ Error: expect(received).toMatchObject(expected)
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
  294 |       }))).toEqual([]);
  295 |     }
  296 |   });
  297 | 
  298 |   test("respects reduced motion without decorative homepage animation", async ({ page }) => {
  299 |     await page.emulateMedia({ reducedMotion: "reduce" });
  300 |     await page.goto("/");
  301 |     const animated = await page.locator("main *").evaluateAll((elements) =>
  302 |       elements.filter((element) => parseFloat(getComputedStyle(element).animationDuration) > 0).length,
```
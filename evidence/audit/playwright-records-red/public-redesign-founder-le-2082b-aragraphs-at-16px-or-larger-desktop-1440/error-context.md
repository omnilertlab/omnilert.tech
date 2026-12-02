# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: public-redesign.spec.ts >> founder-led public shell >> keeps substantive public paragraphs at 16px or larger
- Location: tests\e2e\public-redesign.spec.ts:134:3

# Error details

```
Test timeout of 60000ms exceeded.
```

```
Error: page.goto: Test timeout of 60000ms exceeded.
Call log:
  - navigating to "http://127.0.0.1:3001/about", waiting until "load"

```

# Page snapshot

```yaml
- generic [active] [ref=f7e1]:
  - link "Skip to content" [ref=f7e2] [cursor=pointer]:
    - /url: "#main"
  - banner [ref=f7e3]:
    - generic [ref=f7e4]:
      - link "Omnilert home" [ref=f7e5] [cursor=pointer]:
        - /url: /
        - generic [ref=f7e7]: Omnilert
      - navigation "Primary" [ref=f7e8]:
        - link "Projects" [ref=f7e9] [cursor=pointer]:
          - /url: /projects
        - link "Roadmap" [ref=f7e10] [cursor=pointer]:
          - /url: /roadmap
        - link "Docs" [ref=f7e11] [cursor=pointer]:
          - /url: /docs
        - link "About" [ref=f7e12] [cursor=pointer]:
          - /url: /about
      - generic [ref=f7e13]:
        - link "Search" [ref=f7e14] [cursor=pointer]:
          - /url: /search
        - button "Toggle theme" [ref=f7e15] [cursor=pointer]
  - main [ref=f7e18]:
    - generic [ref=f7e21]:
      - generic [ref=f7e22]:
        - paragraph [ref=f7e23]: Founder & software developer
        - heading "Mehrshad Hamavandy" [level=1] [ref=f7e24]
      - generic [ref=f7e25]:
        - paragraph [ref=f7e26]: Mehrshad Hamavandy founded Omnilert Lab and builds its software platform.
        - link "GitHub profile" [ref=f7e27] [cursor=pointer]:
          - /url: https://github.com/omnilertlab
    - generic [ref=f7e30]:
      - generic [ref=f7e31]:
        - heading "How I work" [level=2] [ref=f7e32]
        - paragraph [ref=f7e33]: Omnilert Lab is a single-founder engineering workspace, not a fictional agency portfolio.
      - generic [ref=f7e34]:
        - article [ref=f7e35]:
          - heading "Make the interface legible" [level=3] [ref=f7e36]
          - paragraph [ref=f7e37]: Clear hierarchy, keyboard access and honest states matter as much as the visual system.
        - article [ref=f7e38]:
          - heading "Keep the data model durable" [level=3] [ref=f7e39]
          - paragraph [ref=f7e40]: Published work, revisions and source metadata should remain understandable as the platform changes.
        - article [ref=f7e41]:
          - heading "Document decisions beside the code" [level=3] [ref=f7e42]
          - paragraph [ref=f7e43]: Architecture notes, API references and changelogs explain how a system works and what changed.
        - article [ref=f7e44]:
          - heading "Test the failure paths" [level=3] [ref=f7e45]
          - paragraph [ref=f7e46]: Validation, privacy boundaries, empty states and degraded behavior are part of the product.
    - generic [ref=f7e49]:
      - generic [ref=f7e50]:
        - heading "Follow the engineering record" [level=2] [ref=f7e51]
        - paragraph [ref=f7e52]: Public projects, documentation and releases are the useful record of the work. Unsupported metrics are not used as a substitute for it.
      - generic [ref=f7e53]:
        - link "View projects" [ref=f7e54] [cursor=pointer]:
          - /url: /projects
        - link "Read the docs" [ref=f7e55] [cursor=pointer]:
          - /url: /docs
  - contentinfo [ref=f7e56]:
    - generic [ref=f7e57]:
      - generic [ref=f7e58]:
        - generic [ref=f7e59]:
          - paragraph [ref=f7e60]: Omnilert
          - paragraph [ref=f7e61]: Software by Mehrshad Hamavandy, built in the open with clear engineering decisions.
          - paragraph [ref=f7e62]: Founded and built by Mehrshad Hamavandy.
          - generic "Configuration healthy" [ref=f7e64]: Local workspace
        - generic [ref=f7e69]:
          - navigation "Explore" [ref=f7e70]:
            - paragraph [ref=f7e71]: Explore
            - list [ref=f7e72]:
              - listitem [ref=f7e73]:
                - link "Projects" [ref=f7e74] [cursor=pointer]:
                  - /url: /projects
              - listitem [ref=f7e75]:
                - link "Roadmap" [ref=f7e76] [cursor=pointer]:
                  - /url: /roadmap
              - listitem [ref=f7e77]:
                - link "Documentation" [ref=f7e78] [cursor=pointer]:
                  - /url: /docs
              - listitem [ref=f7e79]:
                - link "About Mehrshad" [ref=f7e80] [cursor=pointer]:
                  - /url: /about
          - navigation "Engineering" [ref=f7e81]:
            - paragraph [ref=f7e82]: Engineering
            - list [ref=f7e83]:
              - listitem [ref=f7e84]:
                - link "Changelog" [ref=f7e85] [cursor=pointer]:
                  - /url: /changelog
              - listitem [ref=f7e86]:
                - link "System status" [ref=f7e87] [cursor=pointer]:
                  - /url: /status
              - listitem [ref=f7e88]:
                - link "Stack explorer" [ref=f7e89] [cursor=pointer]:
                  - /url: /tools/stack-explorer
              - listitem [ref=f7e90]:
                - link "Search" [ref=f7e91] [cursor=pointer]:
                  - /url: /search
          - navigation "Trust" [ref=f7e92]:
            - paragraph [ref=f7e93]: Trust
            - list [ref=f7e94]:
              - listitem [ref=f7e95]:
                - link "Disclosures" [ref=f7e96] [cursor=pointer]:
                  - /url: /disclosures
              - listitem [ref=f7e97]:
                - link "Privacy" [ref=f7e98] [cursor=pointer]:
                  - /url: /privacy
              - listitem [ref=f7e99]:
                - link "Accessibility" [ref=f7e100] [cursor=pointer]:
                  - /url: /accessibility
              - listitem [ref=f7e101]:
                - link "Terms" [ref=f7e102] [cursor=pointer]:
                  - /url: /terms
      - generic [ref=f7e103]:
        - paragraph [ref=f7e104]: © 2026 Omnilert. All rights reserved.
        - paragraph [ref=f7e105]: omnilert.tech
```

# Test source

```ts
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
> 152 |       await page.goto(route);
      |                  ^ Error: page.goto: Test timeout of 60000ms exceeded.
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
```
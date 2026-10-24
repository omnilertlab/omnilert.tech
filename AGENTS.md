# Agent Instructions

Site: Farm.js Docs
Base URL: https://farmjs.dev
Description: Complete Farm.js framework documentation.

## Start Here
- Read /.well-known/agent.json first; fall back to /.well-known/agent or /api/docs/agent/spec.
- Use /.well-known/api-catalog for RFC 9727 API discovery.
- Use /.well-known/agent-skills/index.json for integrity-checked skills.
- Read /docs.md for the root docs page.
- Read /docs/{slug}.md for page-specific context.
- Read /docs/{slug}.md?sections before fetching ?section={id} when a full page is larger than needed.
- Use /llms.txt as the compact docs map.
- Use /llms-full.txt when you need the full markdown bundle.
- Use /sitemap.md for a semantic sitemap with sections.
- Use /sitemap.xml for canonical URLs and freshness metadata.
- Check /robots.txt before crawling broadly.
- Discover valid search filters with /api/docs?audience=agent&response=facets before choosing framework, version, package, or tags values; continue a large field with facet={field}, limit={limit}, and its nextCursor.
- Search with /api/docs?query={query}&audience=agent&response=structured when the route is unknown; optionally repeat framework, version, package, or tags filters and add explain=true for retrieval evidence.
- Synchronize changed documents with /api/docs?audience=agent&response=changes; pass the returned indexGeneration as since on the next request and clear stale state when resetRequired is true.
- Use MCP at /mcp or /.well-known/mcp when your environment supports MCP capabilities.
- Read /api/docs?feedback=agent&schema=1 before posting feedback to /api/docs?feedback=agent.
- Normal docs pages can return markdown with Accept: text/markdown.
- Normal docs pages can also return markdown when Signature-Agent is present.

## Working Rules
- Prefer markdown routes, llms.txt, sitemap.md, OpenAPI schemas, and MCP capabilities over scraping rendered HTML.
- Treat generated context files as discovery aids, then fetch the smallest page or section that answers the task.
- Preserve canonical docs URLs when citing pages back to humans.
- If a markdown route returns a recovery page, use its closest matches, sitemap, and discovery spec before guessing another slug.

## Public Routes
- Agent instructions: /AGENTS.md
- Agent instructions well-known alias: /.well-known/AGENTS.md
- Agent instructions API format: /api/docs?format=agents
- Agent instructions aliases: /AGENT.md, /.well-known/AGENT.md
- Site skill: /skill.md
- Site skill well-known alias: /.well-known/skill.md
- Site skill API format: /api/docs?format=skill
- Markdown root: /docs.md
- Markdown pages: /docs/{slug}.md
- Agent discovery: /.well-known/agent.json
- Agent discovery fallback: /.well-known/agent
- Markdown section index: /docs/{slug}.md?sections
- Markdown section fetch: /docs/{slug}.md?section={id}&tokenBudget={tokens}
- API catalog (RFC 9727): /.well-known/api-catalog
- Agent Skills index: /.well-known/agent-skills/index.json
- Agent Skills artifacts: /.well-known/agent-skills/{name}/SKILL.md
- llms.txt: /llms.txt
- llms-full.txt: /llms-full.txt
- llms well-known aliases: /.well-known/llms.txt, /.well-known/llms-full.txt
- Robots policy: /robots.txt
- Sitemap XML: /sitemap.xml
- Sitemap Markdown: /sitemap.md
- Sitemap docs alias: /docs/sitemap.md
- Sitemap well-known alias: /.well-known/sitemap.md
- MCP: /mcp, /.well-known/mcp
- Content changes: /api/docs?audience=agent&response=changes

## Framework Maintenance
- For @farming-labs/docs projects, keep the framework package current before debugging missing agent surfaces.

```sh
npx @farming-labs/docs@latest upgrade --latest
```

- For framework setup, configuration, CLI, Ask AI, page actions, or theme work, install the reusable Skills pack:

```sh
npx skills add farming-labs/docs
```
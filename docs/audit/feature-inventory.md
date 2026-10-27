# Atelier Foundry - Feature Inventory ([AUD-DLV-2], [AUD-PRE-3])

Comprehensive inventory of all implemented studio features across the three core surfaces.

## Surface 1: Public Startup Studio Website
- **Landing Page (`/`)**: Hero value proposition, portfolio KPI counters, telemetry ticker, division manifesto links, CTA.
- **Projects Directory (`/projects`)**: Synchronized grid and table presentations, status filters, search, and 3-project comparison matrix.
- **Project Detail (`/projects/[slug]`)**: Scroll-spy sub-nav, metrics grid, interactive demo runner, architecture diagram, roadmap, releases, and ecosystem dependencies.
- **Project Documentation (`/projects/[slug]/docs/[docSlug]`)**: 3-column reader layout, token count, GFM Markdown rendering, navigation breadcrumbs, and `.md` twin negotiation.
- **Studio Documentation & Guides (`/docs`, `/docs/[slug]`)**: 12 seeded architectural guides with reading time and token estimates.
- **Roadmap Board (`/roadmap`)**: Studio-wide roadmap aggregating published milestones by quarter.
- **Changelog Feed (`/changelog`)**: Portfolio-wide release stream with categorised bullets (Added, Changed, Fixed, Security, Breaking).
- **Interactive Stack Explorer (`/tools/stack-explorer`)**: Real-time calculator computing sub-aggregates from multi-facet selections, shareable URLs, and no-JS GET fallback.
- **System Status (`/status`)**: Live component status, 90-day uptime bars, sync runs, and webhook ledger.
- **Compliance & Legal Pages**: `/privacy`, `/privacy/my-data`, `/terms`, `/accessibility`, `/disclosures`.

## Surface 2: Admin Control Center (`/admin/*`)
- **Executive Overview (`/admin`)**: Portfolio KPIs, health distribution, pending proposal approvals queue.
- **Multi-View Projects Workspace (`/admin/projects`)**: Table and Kanban board views with optimistic inline cell editing and batch actions.
- **Project Editor (`/admin/projects/[id]`)**: Full project CRUD, lifecycle transitions (publish, unpublish, archive, soft-delete, restore), and draft diff drawer.
- **Documentation Tree Editor (`/admin/projects/[id]/docs`)**: Nested document page tree editor with token budgeting.
- **Release Manager (`/admin/projects/[id]/releases`)**: Structured semver release editor with category builders.
- **Roadmap Manager (`/admin/projects/[id]/roadmap`)**: Milestone Kanban board with one-click conversion to release drafts.
- **Revision History (`/admin/projects/[id]/revisions`)**: Immutable append-only audit trail with field-level diff table and one-click rollback.
- **Proposals Review Queue (`/admin/proposals`)**: Mandatory human-in-the-loop review for agent and contributor writes with diff drawer.
- **Media Library (`/admin/media`)**: Asset manager with SHA-256 deduplication and reference tracking.
- **Scoped API Tokens (`/admin/tokens`)**: Capability-scoped API token issuance and revocation.
- **Webhooks Manager (`/admin/webhooks`)**: Outbound webhook configuration, signature keys, and delivery replay.
- **Audit Log Explorer (`/admin/activity`)**: Searchable and filterable audit trail of all mutations.
- **Studio Settings (`/admin/settings`)**: White-label studio branding, accent colors, and legal-gated feature flags.

## Surface 3: Agent-Native & Automation Surface
- **Discovery**: `/.well-known/agent.json`, `/AGENTS.md`, `/llms.txt`, `/llms-full.txt`.
- **MCP Server (`/api/mcp`)**: Model Context Protocol JSON-RPC tools and prompts.
- **Content Twins**: Real-time markdown mirrors for every public surface via `.md` routes and Accept header negotiation.
- **OpenAPI (`/api/openapi.json`)**: Strict RFC-compliant OpenAPI 3.1 schema.
- **Webhooks (`/api/v1/webhooks/*`)**: HMAC-SHA256 signed inbound and outbound webhooks.

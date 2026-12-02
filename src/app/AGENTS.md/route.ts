import { getStudioProfile } from "@/lib/content/studio";
import { estimateTokens, guardPublicMachineRoute } from "@/lib/content/agent-surfaces";
import { availableMcpTools } from "@/lib/mcp";

export const dynamic = "force-dynamic";

/**
 * Dynamic Agent Operating Guide ([AGT-1]).
 *
 * Lists all discovery URLs, Markdown routes, section slicing parameters,
 * MCP tools, and Admin API conventions.
 */
export async function buildAgentGuide(): Promise<string> {
  const studio = await getStudioProfile();
  const flags = studio.featureFlags;
  const lines = [
    "# Agent Operating Guide",
    "",
    "> " + studio.studioName + " - " + studio.tagline,
    "",
    "## Discovery URLs",
    "",
    "- /.well-known/agent.json - structured agent capability manifest",
    "- /.well-known/api-catalog - RFC 9727 API catalog",
    "- /.well-known/mcp - MCP protocol and transport manifest",
    "- /llms.txt - compact directory map",
    "- /llms-full.txt - complete markdown bundle of all public content",
    "- /sitemap.md - semantic markdown sitemap with token estimates",
    "- /api/openapi.json - OpenAPI 3.1 specification",
    "",
    "## Markdown Routes",
    "",
    "- / - studio overview via Accept: text/markdown or X-Agent-Client: true",
    "- /projects.md - directory of all public projects",
    "- /projects/[slug].md - full single-project document with docs and releases",
    ...(flags.docsEnabled === false ? [] : ["- /projects/[slug]/docs/[docSlug].md - dedicated project documentation page"]),
    ...(flags.releasesEnabled === false ? [] : ["- /changelog.md - studio release stream"]),
    ...(flags.roadmapEnabled === false ? [] : ["- /roadmap.md - strategic roadmap and milestones"]),
    "",
    "## Section Slicing Parameters",
    "",
    "- GET /projects/[slug].md?sections - returns JSON listing section ids and token sizes",
    "- GET /projects/[slug].md?section={id}&tokenBudget={n} - returns requested section truncated at safe block boundaries",
    "",
    "## MCP Tools",
    "",
    "- Endpoint: /api/mcp (transport: HTTP JSON-RPC 2.0)",
    ...availableMcpTools(flags).map((tool) => "- " + tool.name + ": " + tool.description),
    "",
    "## Admin API Conventions",
    "",
    "- Base Path: /api/v1/admin",
    "- Authentication: Bearer token (fnd_ prefix) or session cookie",
    "- Dry-Run Simulation: Append ?dryRun=true to write operations (POST/PATCH/DELETE) to simulate effects without DB writes (HTTP 200, X-Foundry-Dry-Run: true)",
    "- Idempotency: Pass Idempotency-Key: <unique-key> on write requests. Duplicate requests replay response with Idempotent-Replay: true",
    "- Proposal Staging: Writes requiring human review return HTTP 202 with Location: /api/v1/admin/proposals/{id}",
    "- Error Envelope: RFC 7807-compatible problem+json with { error: { code, message, requestId, details? } }",
  ];
  return lines.join("\n");
}

export async function GET() {
  const unavailable = await guardPublicMachineRoute();
  if (unavailable) return unavailable;
  const body = await buildAgentGuide();
  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      "X-Content-Token-Estimate": String(estimateTokens(body)),
      "Cache-Control": "public, max-age=0, s-maxage=300",
    },
  });
}

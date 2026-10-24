import { listPublicProjects } from "@/lib/content/projects";
import { getPublicDivisions, getStudioProfile } from "@/lib/content/studio";
import { listPublicGuides } from "@/lib/content/guides";
import { jsonHeaders } from "@/lib/content/agent-surfaces";

export const dynamic = "force-dynamic";

/**
 * Capability manifest for autonomous agents ([AGT-2]).
 *
 * An agent reads this first: it lists every machine-readable entry point with a
 * media type and an approximate token cost, so a client can choose the smallest
 * surface that answers its question instead of scraping HTML.
 */
async function build() {
  const [studio, divisions, projects, guides] = await Promise.all([
    getStudioProfile(),
    getPublicDivisions(),
    listPublicProjects(),
    listPublicGuides(),
  ]);
  return {
    name: studio.studioName,
    tagline: studio.tagline,
    legalName: studio.legalEntityName,
    canonical: "https://" + studio.primaryDomain,
    contact: studio.supportEmail,
    updated: new Date().toISOString(),
    "api-catalog": "/.well-known/api-catalog",
    openapi: "/api/openapi.json",
    mcp: { endpoint: "/api/mcp", alias: "/mcp", manifest: "/.well-known/mcp" },
    markdown: {
      directory: "/llms.txt",
      bundle: "/llms-full.txt",
      sitemap: "/sitemap.md",
      negotiation: "Send Accept: text/markdown on any public HTML page to receive the markdown rendering.",
    },
    feeds: { changelog: "/changelog.xml", sitemap: "/sitemap.xml", robots: "/robots.txt" },
    rateLimits: { anonymous: "60 requests/minute per hashed client key", authenticated: "600 requests/minute" },
    content: {
      projects: projects.length,
      divisions: divisions.length,
      guides: guides.length,
      projectIndex: "/projects.md",
    },
    policies: { privacy: "/privacy", terms: "/terms", disclosures: "/disclosures", accessibility: "/accessibility" },
  };
}

export async function GET() {
  const body = await build();
  return new Response(JSON.stringify(body, null, 2), { status: 200, headers: jsonHeaders(body) });
}

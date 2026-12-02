import { listPublicProjects } from "@/lib/content/projects";
import { getPublicDivisions, getStudioProfile } from "@/lib/content/studio";
import { listPublicGuides } from "@/lib/content/guides";
import { estimateTokens, guardPublicMachineRoute, markdownHeaders } from "@/lib/content/agent-surfaces";

export const dynamic = "force-dynamic";

/**
 * Semantic sitemap in markdown with per-section token estimates ([AGT-4]).
 *
 * Unlike XML sitemaps this is meant to be read: one line per destination, a
 * short summary, and the cost of fetching it, so an agent can plan a crawl.
 */
async function build(): Promise<string> {
  const studio = await getStudioProfile();
  const flags = studio.featureFlags;
  const [divisions, projects, guides] = await Promise.all([
    getPublicDivisions(),
    listPublicProjects({ excludeDemo: true }),
    flags.docsEnabled === false ? Promise.resolve([]) : listPublicGuides(),
  ]);
  const lines = ["# Sitemap", "", "> " + studio.studioName + " - " + studio.tagline, ""];
  const section = (title: string, rows: Array<[string, string]>) => {
    lines.push("## " + title, "");
    for (const [path, summary] of rows) lines.push("- " + path + " - " + summary);
    lines.push("");
  };

  section("Studio", [
    ["/", "studio overview and featured work"],
    ["/about", "who runs the studio and how it works"],
    ...(flags.roadmapEnabled === false ? [] : [["/roadmap", "cross-project roadmap"] as [string, string]]),
    ...(flags.releasesEnabled === false ? [] : [["/changelog", "studio-wide release stream"] as [string, string]]),
    ["/status", "public status and incident history"],
    ["/ecosystem", "how the projects relate to each other"],
  ]);
  section("Projects", projects.slice(0, 200).map((project) => ["/" + "projects/" + project.slug, project.name + " - " + project.tagline]));
  section("Divisions", divisions.map((division) => ["/division/" + division.slug, division.name + " - " + division.tagline]));
  if (flags.docsEnabled !== false) section("Documentation", guides.map((guide) => ["/docs/" + guide.slug, guide.title]));
  section("Machine-readable", [
    ["/llms.txt", "compact directory map"],
    ["/llms-full.txt", "complete markdown bundle of all public content"],
    ["/projects.md", "every public project as markdown"],
    ["/api/openapi.json", "OpenAPI 3.1 document for the REST API"],
    ["/.well-known/agent.json", "agent capability manifest"],
    ["/api/mcp", "model context protocol endpoint"],
  ]);

  const body = lines.join("\n");
  lines.push("---", "", "Total estimated tokens: " + estimateTokens(body), "");
  return lines.join("\n");
}

export async function GET() {
  const unavailable = await guardPublicMachineRoute();
  if (unavailable) return unavailable;
  const text = await build();
  return new Response(text, { status: 200, headers: markdownHeaders(text) });
}

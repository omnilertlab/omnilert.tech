import { listPublicProjects } from "@/lib/content/projects";
import { getPublicDivisions, getStudioProfile } from "@/lib/content/studio";
import { listPublicGuides } from "@/lib/content/guides";
import { estimateTokens, guardPublicMachineRoute } from "@/lib/content/agent-surfaces";

export const dynamic = "force-dynamic";

async function build(): Promise<string> {
  const studio = await getStudioProfile();
  const flags = studio.featureFlags;
  const [divisions, projects, guides] = await Promise.all([
    getPublicDivisions(),
    listPublicProjects({ excludeDemo: true }),
    flags.docsEnabled === false ? Promise.resolve([]) : listPublicGuides(),
  ]);
  const lines = [
    "# " + studio.studioName,
    "",
    "> " + studio.tagline,
    "",
    studio.heroSubheadline,
    "",
    // AD-84: the founder line gives AI engines the entity anchor for the
    // name; the full profile lives at /about.
    "Founded by " + studio.founderName + " — founder profile: /about.",
    "",
    "## Agent interfaces",
    "",
    "- /projects.md - every public project as markdown",
    "- /projects/[slug].md - one project as markdown",
    ...(flags.docsEnabled === false ? [] : ["- /projects/[slug]/docs/[docSlug].md - one documentation page as markdown"]),
    ...(flags.releasesEnabled === false ? [] : ["- /changelog.md - studio-wide release stream"]),
    ...(flags.roadmapEnabled === false ? [] : ["- /roadmap.md - cross-project roadmap"]),
    "- /sitemap.xml, /robots.txt",
    "",
    "## Divisions",
    "",
    ...divisions.map((division) => "- " + division.name + ": " + division.description),
    "",
    "## Done-for-you pilot",
    "",
    "- Competitor baseline + first delta report (https://omnilert.tech/pilot): $149 one-time, human-verified whole-catalogue baseline for up to five competitor Shopify stores you name, plus a first delta report with before/after values. Not an alerts subscription, nothing to install. Full refund if the first delta report is not delivered within 5 business days after intake, or if a named store is blocked or not on Shopify. Labelled sample report: https://omnilert.tech/pilot/sample",
    "",
    "## Flagships",
    "",
    "- Plasma (https://omnilertlab.github.io/plasma/): ~1MB container TUI, CLI and confirm-gated MCP server written in Blood. Safe Docker/Podman disk reclaim with dry-run preview, Exit 137/OOM diagnostics. Install: brew install omnilertlab/tap/plasma. Source: https://github.com/omnilertlab/plasma",
    "- mcp-doctor (https://mcp-doctor.omnilert.tech): Local MCP config scanner for leaked secrets, dangerous permissions, tool poisoning and schema drift, scored 0-100 with one-command autofix. Install: npx @omnilertlab/mcp-doctor. Source: https://github.com/omnilertlab/mcp-doctor",
    "- Rattle by Example (https://rattle.omnilert.tech): Interactive guide and playground for Anthropic's Rattle verified programming language, with 10 example-first chapters and sourced/illustrative labels. Source: https://github.com/omnilertlab/rattle-by-example",
    "",
    "## Projects",
    "",
    ...projects.map((project) => "- " + project.name + " (/projects/" + project.slug + "): " + project.tagline),
    ...(flags.docsEnabled === false ? [] : [
      "",
      "## Guides",
      "",
      ...guides.map((guide) => "- " + guide.title + " (/docs/" + guide.slug + "): " + guide.summary),
    ]),
  ];
  return lines.join("\n");
}

export async function GET() {
  const unavailable = await guardPublicMachineRoute();
  if (unavailable) return unavailable;
  const body = await build();
  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      "X-Content-Token-Estimate": String(estimateTokens(body)),
      "Cache-Control": "public, max-age=0, s-maxage=300",
    },
  });
}

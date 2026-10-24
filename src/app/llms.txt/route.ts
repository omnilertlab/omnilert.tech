import { listPublicProjects } from "@/lib/content/projects";
import { getPublicDivisions, getStudioProfile } from "@/lib/content/studio";
import { listPublicGuides } from "@/lib/content/guides";
import { estimateTokens } from "@/lib/content/agent-surfaces";

export const dynamic = "force-dynamic";

async function build(): Promise<string> {
  const [studio, divisions, projects, guides] = await Promise.all([
    getStudioProfile(),
    getPublicDivisions(),
    listPublicProjects(),
    listPublicGuides(),
  ]);
  const lines = [
    "# " + studio.studioName,
    "",
    "> " + studio.tagline,
    "",
    studio.heroSubheadline,
    "",
    "## Agent interfaces",
    "",
    "- /projects.md - every public project as markdown",
    "- /projects/[slug].md - one project as markdown",
    "- /projects/[slug]/docs/[docSlug].md - one documentation page as markdown",
    "- /changelog.md - studio-wide release stream",
    "- /roadmap.md - cross-project roadmap",
    "- /sitemap.xml, /robots.txt",
    "",
    "## Divisions",
    "",
    ...divisions.map((division) => "- " + division.name + ": " + division.description),
    "",
    "## Projects",
    "",
    ...projects.map((project) => "- " + project.name + " (/projects/" + project.slug + "): " + project.tagline),
    "",
    "## Guides",
    "",
    ...guides.map((guide) => "- " + guide.title + " (/docs/" + guide.slug + "): " + guide.summary),
  ];
  return lines.join("\n");
}

export async function GET() {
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

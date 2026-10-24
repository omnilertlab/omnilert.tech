import { getPublicDocs, getPublicProject, getPublicReleases } from "@/lib/content/projects";

export const dynamic = "force-dynamic";

interface RouteContext { params: Promise<{ slug: string }>; }

export async function GET(_request: Request, context: RouteContext) {
  const { slug } = await context.params;
  const project = await getPublicProject(slug);
  if (!project) {
    return new Response("# Not found\n", {
      status: 404,
      headers: { "Content-Type": "text/markdown; charset=utf-8", "X-Content-Type-Options": "nosniff" },
    });
  }
  const [docs, releases] = await Promise.all([getPublicDocs(project.id), getPublicReleases(project.id)]);
  const lines = [
    "# " + project.name,
    "",
    "> " + project.tagline,
    "",
    project.summary,
    "",
    project.descriptionMarkdown,
    "",
    "## Status",
    "",
    "- status: " + project.status,
    "- health score: " + project.healthScore,
    "- stars: " + project.stars,
    "- commits (30d): " + project.commits30d,
    "- stack: " + project.stack.join(", "),
    "",
    "## Documentation",
    "",
    ...docs.map((doc) => "- " + doc.title + " -> /projects/" + project.slug + "/docs/" + doc.slug),
    "",
    "## Releases",
    "",
    ...releases.map((release) => "- " + release.version + " (" + release.releasedAt.toISOString().slice(0, 10) + "): " + release.title),
  ];
  return new Response(lines.join("\n"), {
    status: 200,
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, max-age=0, s-maxage=60",
    },
  });
}

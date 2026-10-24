import { listPublicProjects } from "@/lib/content/projects";
import { jsonHeaders } from "@/lib/content/agent-surfaces";

export const dynamic = "force-dynamic";

/**
 * Machine-readable project index behind the directory export link ([PUB-6]).
 * Only public fields are projected: no drafts, no internal ids beyond what the
 * markdown surfaces already publish.
 */
export async function GET() {
  const projects = await listPublicProjects();
  const body = {
    generatedAt: new Date().toISOString(),
    count: projects.length,
    projects: projects.map((project) => ({
      slug: project.slug,
      name: project.name,
      tagline: project.tagline,
      summary: project.summary,
      status: project.status,
      featured: project.featured,
      stack: project.stack,
      tags: project.tags,
      stars: project.stars,
      forks: project.forks,
      openIssues: project.openIssues,
      canonical: "/projects/" + project.slug,
      markdown: "/projects/" + project.slug + ".md",
    })),
  };
  return new Response(JSON.stringify(body, null, 2), { status: 200, headers: jsonHeaders(body) });
}

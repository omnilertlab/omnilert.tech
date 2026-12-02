import { listPublicProjects } from "@/lib/content/projects";
import { guardPublicMachineRoute, jsonHeaders } from "@/lib/content/agent-surfaces";
import { getStudioProfile } from "@/lib/content/studio";

export const dynamic = "force-dynamic";

/**
 * Machine-readable project index behind the directory export link ([PUB-6]).
 * Only public fields are projected: no drafts, no internal ids beyond what the
 * markdown surfaces already publish.
 */
export async function GET() {
  const unavailable = await guardPublicMachineRoute();
  if (unavailable) return unavailable;
  const studio = await getStudioProfile();
  const docsEnabled = studio.featureFlags.docsEnabled !== false;
  const releasesEnabled = studio.featureFlags.releasesEnabled !== false;
  const projects = await listPublicProjects({ excludeDemo: true, docsEnabled, releasesEnabled });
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
      ...(docsEnabled ? { docsCount: project.docsCount } : {}),
      ...(releasesEnabled ? { releasesCount: project.releasesCount } : {}),
      contentOrigin: project.contentOrigin,
      repository: project.repository,
      githubSyncedAt: project.githubSyncedAt?.toISOString() ?? null,
      stack: project.stack,
      tags: project.tags,
      canonical: "/projects/" + project.slug,
      markdown: "/projects/" + project.slug + ".md",
    })),
  };
  return new Response(JSON.stringify(body, null, 2), { status: 200, headers: jsonHeaders(body) });
}

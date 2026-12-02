import { listPublicProjects } from "@/lib/content/projects";
import { estimateTokens, guardPublicMachineRoute } from "@/lib/content/agent-surfaces";
import { getStudioProfile } from "@/lib/content/studio";

export const dynamic = "force-dynamic";

async function build(): Promise<string> {
  const studio = await getStudioProfile();
  const docsEnabled = studio.featureFlags.docsEnabled !== false;
  const releasesEnabled = studio.featureFlags.releasesEnabled !== false;
  const projects = await listPublicProjects({ excludeDemo: true, docsEnabled, releasesEnabled });
  const lines = ["# Projects", ""];
  for (const project of projects) {
    lines.push("## " + project.name);
    lines.push("");
    lines.push("- slug: " + project.slug);
    lines.push("- status: " + project.status);
    lines.push("- tagline: " + project.tagline);
    lines.push("- summary: " + project.summary);
    if (docsEnabled) lines.push("- docs: " + project.docsCount);
    if (releasesEnabled) lines.push("- releases: " + project.releasesCount);
    lines.push("");
  }
  return lines.join("\n");
}

export async function GET() {
  const unavailable = await guardPublicMachineRoute();
  if (unavailable) return unavailable;
  const text = await build();
  return new Response(text, {
    status: 200,
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      "X-Content-Token-Estimate": String(estimateTokens(text)),
      "Cache-Control": "public, max-age=0, s-maxage=60",
    },
  });
}

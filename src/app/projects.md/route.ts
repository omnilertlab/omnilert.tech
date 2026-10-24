import { listPublicProjects } from "@/lib/content/projects";
import { estimateTokens } from "@/lib/content/agent-surfaces";

export const dynamic = "force-dynamic";

async function build(): Promise<string> {
  const projects = await listPublicProjects();
  const lines = ["# Projects", ""];
  for (const project of projects) {
    lines.push("## " + project.name);
    lines.push("");
    lines.push("- slug: " + project.slug);
    lines.push("- status: " + project.status);
    lines.push("- tagline: " + project.tagline);
    lines.push("- summary: " + project.summary);
    lines.push("- health: " + project.healthScore);
    lines.push("- docs: " + project.docsCount + ", releases: " + project.releasesCount);
    lines.push("");
  }
  return lines.join("\n");
}

export async function GET() {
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

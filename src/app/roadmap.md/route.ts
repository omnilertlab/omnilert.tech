import { getPublicRoadmap, listPublicProjects } from "@/lib/content/projects";
import { estimateTokens } from "@/lib/content/agent-surfaces";

export const dynamic = "force-dynamic";

async function build(): Promise<string> {
  const projects = await listPublicProjects();
  const lines = ["# Roadmap", ""];
  for (const project of projects) {
    const items = await getPublicRoadmap(project.id);
    if (items.length === 0) continue;
    lines.push("## " + project.name, "");
    for (const item of items) {
      lines.push("- [" + item.status + "] " + item.title + (item.quarterLabel ? " (" + item.quarterLabel + ")" : ""));
    }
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

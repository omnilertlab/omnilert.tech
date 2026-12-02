import { getPublicChangelog } from "@/lib/content/projects";
import { estimateTokens, guardPublicMachineRoute } from "@/lib/content/agent-surfaces";

export const dynamic = "force-dynamic";

async function build(): Promise<string> {
  const entries = await getPublicChangelog(60, { excludeDemo: true });
  const lines = ["# Changelog", ""];
  for (const entry of entries) {
    lines.push("## " + entry.projectName + " " + entry.version + " - " + entry.title);
    lines.push("");
    lines.push(entry.releasedAt.toISOString().slice(0, 10));
    lines.push("");
    for (const item of entry.added) lines.push("- " + item);
    lines.push("");
  }
  return lines.join("\n");
}

export async function GET() {
  const unavailable = await guardPublicMachineRoute("releasesEnabled");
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

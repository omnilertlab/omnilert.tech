import { getPublicDoc, getPublicProject } from "@/lib/content/projects";
import { estimateTokens } from "@/lib/content/agent-surfaces";

export const dynamic = "force-dynamic";

interface RouteContext { params: Promise<{ slug: string; docSlug: string }>; }

export async function GET(_request: Request, context: RouteContext) {
  const { slug, docSlug } = await context.params;
  const project = await getPublicProject(slug);
  const doc = project ? await getPublicDoc(project.id, docSlug) : null;
  if (!project || !doc) {
    return new Response("# Not found\n", {
      status: 404,
      headers: { "Content-Type": "text/markdown; charset=utf-8", "X-Content-Type-Options": "nosniff" },
    });
  }
  const body = ["# " + doc.title, "", "> " + doc.summary, "", doc.bodyMarkdown].join("\n");
  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      "X-Content-Token-Estimate": String(estimateTokens(body)),
      "Cache-Control": "public, max-age=0, s-maxage=60",
    },
  });
}

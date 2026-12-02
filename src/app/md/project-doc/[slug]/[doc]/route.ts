import { estimateTokens, guardPublicMachineRoute } from "@/lib/content/agent-surfaces";
import { getPublicDoc, getPublicProject } from "@/lib/content/projects";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ slug: string; doc: string }>;
}

const markdownHeaders = {
  "Content-Type": "text/markdown; charset=utf-8",
  "X-Content-Type-Options": "nosniff",
};

/**
 * Markdown twin of a project document ([PUB-5], [AGT-5]).
 *
 * The twin lives under /md and not next to the reader page: App Router normalised
 * "app/projects/[slug]/docs/[docSlug].md/route.ts" onto the page's own path, so the
 * route handler shadowed the page and the page component never ran. Middleware
 * rewrites "/projects/<slug>/docs/<doc>.md" here, which keeps both URLs working.
 */
export async function GET(_request: Request, context: RouteContext): Promise<Response> {
  const unavailable = await guardPublicMachineRoute("docsEnabled");
  if (unavailable) return unavailable;
  const { slug, doc: docSlug } = await context.params;
  const notFound = (): Response =>
    new Response("# Not found\n", { status: 404, headers: markdownHeaders });

  const project = await getPublicProject(slug, { docsEnabled: false, releasesEnabled: false });
  if (project === null || project.contentOrigin === "demo") return notFound();
  const doc = await getPublicDoc(project.id, docSlug);
  if (doc === null) return notFound();

  const body = [
    "# " + doc.title,
    "",
    "> " + doc.summary,
    "",
    doc.bodyMarkdown.trim(),
    "",
    "Canonical page: /projects/" + project.slug + "/docs/" + doc.slug,
    "",
  ].join("\n");

  return new Response(body, {
    headers: { ...markdownHeaders, "X-Content-Token-Estimate": String(estimateTokens(body)) },
  });
}

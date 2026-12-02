import { estimateTokens, guardPublicMachineRoute } from "@/lib/content/agent-surfaces";
import { getPublicGuide, guideMarkdown } from "@/lib/content/guides";
import { SEED_GUIDES } from "@/lib/seed/guides";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ path: string[] }>;
}

/**
 * Markdown twin of a studio guide (`/docs/<slug>.md`, [AGT-5], [PUB-15]).
 *
 * The URL space is a catch-all rather than a `[slug].md` dynamic segment: Next
 * strips a trailing `.md` from a dynamic segment's value, so `[slug].md` matched
 * nothing and every guide twin answered 404. Guides are a fixed, build-time list,
 * so the catch-all validates the requested path against the seed module before it
 * touches the database.
 */
export async function GET(request: Request, context: RouteContext): Promise<Response> {
  const unavailable = await guardPublicMachineRoute("docsEnabled");
  if (unavailable) return unavailable;
  const { path } = await context.params;
  const notFound = (): Response =>
    new Response("# Not found\n", {
      status: 404,
      headers: { "Content-Type": "text/markdown; charset=utf-8", "X-Content-Type-Options": "nosniff" },
    });

  // A middleware rewrite here arrives with the page segment name prefixed
  // (["docs", "getting-started.md"]) while a direct hit does not (["getting-started.md"]).
  // Path-to-regexp strips a trailing ".md" from the last parameter, so the middleware
  // also forwards the literal segment and that value wins when it is present.
  const forwarded = request.headers.get("x-twin-segment");
  const segment = forwarded ?? path[path.length - 1] ?? "";
  if (!segment.endsWith(".md")) return notFound();
  const slug = segment.slice(0, -3);
  if (!SEED_GUIDES.some((guide) => guide.slug === slug)) return notFound();

  const guide = await getPublicGuide(slug);
  if (guide === null) return notFound();
  const body = guideMarkdown(guide);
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

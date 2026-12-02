import { guardPublicMachineRoute, jsonHeaders } from "@/lib/content/agent-surfaces";
import { getStudioProfile } from "@/lib/content/studio";

export const dynamic = "force-dynamic";

/**
 * RFC 9727 API catalog ([AGT-2]). Points at the OpenAPI document and the MCP
 * endpoint so a client can discover the HTTP surface without reading markup.
 */
export async function GET() {
  const unavailable = await guardPublicMachineRoute();
  if (unavailable) return unavailable;
  const studio = await getStudioProfile();
  const docsEnabled = studio.featureFlags.docsEnabled !== false;
  const body = {
    linkset: [
      {
        anchor: "/api/openapi.json",
        "service-desc": [{ href: "/api/openapi.json", type: "application/vnd.oai.openapi+json;version=3.1" }],
        ...(docsEnabled ? { "service-doc": [{ href: "/docs/api", type: "text/html" }] } : {}),
        "service-meta": [{ href: "/.well-known/agent.json", type: "application/json" }],
      },
      {
        anchor: "/api/mcp",
        "service-desc": [{ href: "/.well-known/mcp", type: "application/json" }],
        "service-meta": [{ href: "/api/mcp", type: "application/json" }],
      },
    ],
  };
  return new Response(JSON.stringify(body, null, 2), { status: 200, headers: jsonHeaders(body) });
}

import { guardPublicMachineRoute, jsonHeaders } from "@/lib/content/agent-surfaces";
import { getStudioProfile } from "@/lib/content/studio";

export const dynamic = "force-dynamic";

/** Discovery document for the MCP server ([AGT-7], [AGT-8]). */
export async function GET() {
  const unavailable = await guardPublicMachineRoute();
  if (unavailable) return unavailable;
  const studio = await getStudioProfile();
  const body = {
    protocol: "mcp",
    versions: ["2025-06-18", "2025-03-26"],
    transport: { type: "streamable-http", url: "/api/mcp", methods: ["GET", "POST"] },
    alias: "/mcp",
    auth: {
      scheme: "bearer",
      description: "Scoped agent tokens minted in the admin console. Read-only tools work without a token; mutating tools require project.write or proposal.submit.",
    },
    capabilities: { tools: true, resources: true, prompts: false },
    ...(studio.featureFlags.docsEnabled === false ? {} : { documentation: "/docs/api" }),
  };
  return new Response(JSON.stringify(body, null, 2), { status: 200, headers: jsonHeaders(body) });
}

import "server-only";
import { route } from "@/lib/api/route";

/**
 * POST /api/mcp-pilot-lead — founding MCP pilot lead capture.
 *
 * The $499 Polar product/checkout is not created yet (owner-console gate),
 * so the landing page must not fake a checkout. This same-origin route
 * (the site CSP is connect-src 'self') forwards the request server-side to
 * the Venture Factory Worker's existing public lead intake, which stores
 * the lead and notifies the operator. UTM attribution is preserved.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const LEADS_ENDPOINT =
  "https://venture-factory-muse-inbox.omnilertlab.workers.dev/api/leads";

function clean(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function json(body: Record<string, unknown>, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store, private",
    },
  });
}

export const POST = route(
  async ({ request }) => {
    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return json({ ok: false, error: "Invalid request body" }, 400);
    }

    const name = clean(body.name, 160);
    const email = clean(body.email, 254);
    const need = clean(body.need, 4000);
    if (!name || !email || !need) {
      return json({ ok: false, error: "Name, work email and API details are required" }, 422);
    }

    const payload = {
      name,
      email,
      company: clean(body.company, 200),
      need: "MCP pilot $499 founding request. " + need,
      budget_range: "$499 founding pilot",
      website_url: clean(body.website_url, 200),
      source_actor: "mcp-pilot-499",
      utm_source: clean(body.utm_source, 80) || "omnilert_tech",
      utm_campaign: clean(body.utm_campaign, 80) || "mcp-pilot-499",
    };

    let upstream: Response;
    try {
      upstream = await fetch(LEADS_ENDPOINT, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "https://omnilert.tech",
        },
        body: JSON.stringify(payload),
      });
    } catch {
      return json({ ok: false, error: "Lead intake unreachable" }, 502);
    }

    if (!upstream.ok) {
      return json(
        { ok: false, error: "Lead intake rejected the request (" + upstream.status + ")" },
        upstream.status === 429 ? 429 : 502,
      );
    }
    return json({ ok: true, status: "received" }, 201);
  },
  { methods: ["POST"], skipBootstrap: true },
);

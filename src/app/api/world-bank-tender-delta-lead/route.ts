import "server-only";
import { route } from "@/lib/api/route";

/**
 * POST /api/world-bank-tender-delta-lead — 2-field slice capture
 * (work email + sector) for /world-bank-tender-delta. Same-origin route
 * forwarding server-side to the Venture Factory Worker's public lead
 * intake, mirroring /api/mcp-pilot-lead. UTM attribution is preserved.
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

    const email = clean(body.email, 254);
    const sector = clean(body.sector, 200);
    if (!email || !sector) {
      return json({ ok: false, error: "Work email and sector are required" }, 422);
    }

    const payload = {
      name: "World Bank tender delta slice request",
      email,
      company: "Not provided",
      need: "World Bank tender delta slice. Sector: " + sector,
      budget_range: "$1.90 per 1,000 enriched notices",
      website_url: clean(body.website_url, 200),
      source_actor: "world-bank-procurement-mcp",
      utm_source: clean(body.utm_source, 80) || "sample-delta",
      utm_medium: clean(body.utm_medium, 80) || "landing",
      utm_campaign: clean(body.utm_campaign, 80) || "fix04-first-user",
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

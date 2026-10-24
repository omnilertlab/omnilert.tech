import type { Metadata } from "next";
import { desc } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { ensureDatabaseReady } from "@/lib/db/migrate";
import * as schema from "@/lib/db/schema";
import { requireAuth } from "@/lib/auth/current";
import { SectionHeading } from "@/components/ui";
import { Badge } from "@/components/ui/badge";
import { formatRelativeTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Webhooks" };

export default async function WebhooksPage() {
  await requireAuth({ capability: "settings.write" });
  await ensureDatabaseReady();
  const db = getDb().db;
  const [endpoints, deliveries] = await Promise.all([
    db.select().from(schema.webhooksOutbound).orderBy(desc(schema.webhooksOutbound.createdAt)).limit(50),
    db.select().from(schema.webhookDeliveries).orderBy(desc(schema.webhookDeliveries.createdAt)).limit(50),
  ]);

  return (
    <div className="max-w-5xl">
      <SectionHeading level={1} eyebrow="Integrations" title="Webhooks" description="Signed outbound deliveries with retry and backoff; inbound endpoints verify HMAC before mutating anything." />

      <h2 className="mt-8 text-lg font-semibold text-ink">Endpoints ({endpoints.length})</h2>
      {endpoints.length === 0 ? (
        <p className="mt-3 text-sm text-muted">No outbound endpoints configured.</p>
      ) : (
        <ul className="mt-3 divide-y divide-line border-y border-line text-sm">
          {endpoints.map((endpoint) => (
            <li key={endpoint.id} className="flex items-center justify-between gap-4 py-3">
              <span className="text-ink">{endpoint.url}</span>
              <Badge tone={endpoint.isActive ? "success" : "neutral"}>{endpoint.isActive ? "active" : "disabled"}</Badge>
            </li>
          ))}
        </ul>
      )}

      <h2 className="mt-12 text-lg font-semibold text-ink">Recent deliveries ({deliveries.length})</h2>
      {deliveries.length === 0 ? (
        <p className="mt-3 text-sm text-muted">No deliveries recorded.</p>
      ) : (
        <ul className="mt-3 divide-y divide-line border-y border-line text-sm">
          {deliveries.map((delivery) => (
            <li key={delivery.id} className="flex items-center justify-between gap-4 py-3">
              <span className="text-ink">{delivery.event}</span>
              <span className="text-muted">{delivery.responseStatus ?? (delivery.succeededAt ? "ok" : "pending")} · attempt {delivery.attempt} · {formatRelativeTime(new Date(delivery.createdAt))}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

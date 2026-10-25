import type { Metadata } from "next";
import { desc, inArray } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { ensureDatabaseReady } from "@/lib/db/migrate";
import * as schema from "@/lib/db/schema";
import { requireAuth } from "@/lib/auth/current";
import { SectionHeading } from "@/components/ui";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Checkbox, Field } from "@/components/admin/fields";
import { ActionForm } from "@/components/admin/action-form";
import { formatRelativeTime } from "@/lib/utils";
import { INBOUND_ENDPOINT_IDS, INBOUND_ENDPOINT_NAMES, RETRY_LADDER_MS } from "@/lib/webhooks/ledger";
import {
  createWebhookAction,
  replayDeliveryAction,
  toggleWebhookAction,
} from "@/app/(admin)/_actions/p8-actions";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Webhooks" };

/** Events an operator can subscribe an endpoint to. Kept explicit so the form is auditable. */
const OUTBOUND_EVENTS = [
  "project.created",
  "project.updated",
  "project.published",
  "release.published",
  "proposal.approved",
  "webhook.test",
] as const;

const INBOUND_ID_LIST: string[] = Object.values(INBOUND_ENDPOINT_IDS);

function readEvents(raw: string): string[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map((value) => String(value)) : [];
  } catch {
    return [];
  }
}

export default async function WebhooksPage() {
  await requireAuth({ capability: "settings.write" });
  await ensureDatabaseReady();
  const db = getDb().db;
  const [endpoints, outboundDeliveries, inboundDeliveries] = await Promise.all([
    db.select().from(schema.webhooksOutbound).orderBy(desc(schema.webhooksOutbound.createdAt)).limit(50),
    db.select().from(schema.webhookDeliveries).orderBy(desc(schema.webhookDeliveries.createdAt)).limit(50),
    db
      .select()
      .from(schema.webhookDeliveries)
      .where(inArray(schema.webhookDeliveries.webhookId, INBOUND_ID_LIST))
      .orderBy(desc(schema.webhookDeliveries.createdAt))
      .limit(50),
  ]);

  return (
    <div className="max-w-5xl">
      <SectionHeading
        level={1}
        eyebrow="Integrations"
        title="Webhooks"
        description="Signed outbound deliveries with retry and backoff; inbound endpoints verify HMAC before mutating anything."
      />

      <section aria-labelledby="webhook-configure" className="mt-10 rounded border border-line bg-surface p-6">
        <h2 id="webhook-configure" className="text-xs font-medium uppercase tracking-widest text-muted">
          Register an outbound endpoint
        </h2>
        <p className="mt-2 text-sm text-muted">
          Registering the same URL twice updates the existing endpoint rather than creating a duplicate.
          The signing secret is shown once, when the endpoint is created.
        </p>
        <ActionForm action={createWebhookAction} submitLabel="Register endpoint" className="mt-4 grid gap-3 md:grid-cols-2">
          <Field label="Endpoint URL" name="url" type="url" required placeholder="https://example.com/hooks/foundry" />
          <Field label="Label" name="name" placeholder="Release mirror" />
          <fieldset className="md:col-span-2">
            <legend className="text-xs font-medium uppercase tracking-widest text-muted">Events</legend>
            <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {OUTBOUND_EVENTS.map((event) => (
                <Checkbox key={event} label={event} name="events" defaultChecked={event === "project.published"} />
              ))}
            </div>
          </fieldset>
        </ActionForm>
      </section>

      <section aria-labelledby="webhook-endpoints" className="mt-12">
        <h2 id="webhook-endpoints" className="text-lg font-semibold text-ink">
          Endpoints ({endpoints.length})
        </h2>
        {endpoints.length === 0 ? (
          <div className="mt-3">
            <EmptyState title="No outbound endpoints" description="Register an endpoint above to start delivering signed events." />
          </div>
        ) : (
          <ul className="mt-3 divide-y divide-line border-y border-line text-sm">
            {endpoints.map((endpoint) => {
              const events = readEvents(endpoint.eventsJson);
              const isInbound = INBOUND_ID_LIST.includes(endpoint.id);
              return (
                <li key={endpoint.id} className="py-4" data-testid={"endpoint-" + endpoint.id}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium text-ink">{endpoint.name}</p>
                      <p className="mt-1 break-all font-mono text-xs text-muted">{endpoint.url}</p>
                      <p className="mt-1 text-xs text-muted">
                        {events.length > 0 ? events.join(", ") : "no events"}
                        {endpoint.lastDeliveryAt !== null
                          ? " · last delivery " + formatRelativeTime(new Date(endpoint.lastDeliveryAt))
                          : ""}
                        {endpoint.failureCount > 0 ? " · " + String(endpoint.failureCount) + " failure(s)" : ""}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={isInbound ? "neutral" : endpoint.isActive ? "success" : "neutral"}>
                        {isInbound ? "inbound" : endpoint.isActive ? "active" : "paused"}
                      </Badge>
                      {isInbound ? null : (
                        <ActionForm
                          action={toggleWebhookAction}
                          submitLabel={endpoint.isActive ? "Pause" : "Enable"}
                          variant="ghost"
                        >
                          <input type="hidden" name="endpointId" value={endpoint.id} />
                          <input type="hidden" name="activate" value={endpoint.isActive ? "false" : "true"} />
                        </ActionForm>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="webhook-inbound" className="mt-12">
        <h2 id="webhook-inbound" className="text-lg font-semibold text-ink">
          Inbound deliveries ({inboundDeliveries.length})
        </h2>
        <p className="mt-2 text-sm text-muted">
          Verified callbacks from {Object.values(INBOUND_ENDPOINT_NAMES).join(" and ")}. Each row records the
          response, the attempt, and what the handler did with it.
        </p>
        {inboundDeliveries.length === 0 ? (
          <div className="mt-3">
            <EmptyState
              title="No inbound deliveries yet"
              description="Nothing has called the inbound endpoints since this database was seeded."
            />
          </div>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs" data-testid="inbound-deliveries">
              <caption className="sr-only">Inbound webhook deliveries, newest first.</caption>
              <thead>
                <tr className="border-b border-line text-muted">
                  <th scope="col" className="py-2 pr-4 font-medium">Event</th>
                  <th scope="col" className="py-2 pr-4 font-medium">Response</th>
                  <th scope="col" className="py-2 pr-4 font-medium">Attempt</th>
                  <th scope="col" className="py-2 pr-4 font-medium">Received</th>
                  <th scope="col" className="py-2 font-medium">Action</th>
                </tr>
              </thead>
              <tbody>
                {inboundDeliveries.map((delivery) => (
                  <tr key={delivery.id} className="border-b border-line" data-testid={"inbound-row-" + delivery.id}>
                    <td className="py-2 pr-4 font-mono text-ink">{delivery.event}</td>
                    <td className="py-2 pr-4 text-muted">{delivery.responseStatus ?? "pending"}</td>
                    <td className="py-2 pr-4 font-mono text-muted">{delivery.attempt}</td>
                    <td className="py-2 pr-4 text-muted">{formatRelativeTime(new Date(delivery.createdAt))}</td>
                    <td className="py-2">
                      <ActionForm action={replayDeliveryAction} submitLabel="Replay" variant="ghost">
                        <input type="hidden" name="deliveryId" value={delivery.id} />
                      </ActionForm>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section aria-labelledby="webhook-outbound" className="mt-12">
        <h2 id="webhook-outbound" className="text-lg font-semibold text-ink">
          Outbound deliveries ({outboundDeliveries.length})
        </h2>
        <p className="mt-2 text-sm text-muted">
          Failed deliveries retry on a fixed ladder:{" "}
          {RETRY_LADDER_MS.map((ms) => String(Math.round(ms / 1000)) + "s").join(", ")}. Replaying resets the
          clock and bumps the attempt counter.
        </p>
        {outboundDeliveries.length === 0 ? (
          <div className="mt-3">
            <EmptyState
              title="No outbound deliveries yet"
              description="Deliveries appear once the dispatcher sends an event to a subscriber."
            />
          </div>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs" data-testid="outbound-deliveries">
              <caption className="sr-only">Outbound webhook deliveries, newest first.</caption>
              <thead>
                <tr className="border-b border-line text-muted">
                  <th scope="col" className="py-2 pr-4 font-medium">Event</th>
                  <th scope="col" className="py-2 pr-4 font-medium">Response</th>
                  <th scope="col" className="py-2 pr-4 font-medium">Attempt</th>
                  <th scope="col" className="py-2 pr-4 font-medium">Created</th>
                  <th scope="col" className="py-2 font-medium">Action</th>
                </tr>
              </thead>
              <tbody>
                {outboundDeliveries.map((delivery) => (
                  <tr key={delivery.id} className="border-b border-line" data-testid={"outbound-row-" + delivery.id}>
                    <td className="py-2 pr-4 font-mono text-ink">{delivery.event}</td>
                    <td className="py-2 pr-4 text-muted">
                      {delivery.responseStatus ?? (delivery.succeededAt ? "ok" : "pending")}
                    </td>
                    <td className="py-2 pr-4 font-mono text-muted">{delivery.attempt}</td>
                    <td className="py-2 pr-4 text-muted">{formatRelativeTime(new Date(delivery.createdAt))}</td>
                    <td className="py-2">
                      <ActionForm action={replayDeliveryAction} submitLabel="Replay" variant="ghost">
                        <input type="hidden" name="deliveryId" value={delivery.id} />
                      </ActionForm>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
import type { Metadata } from "next";
import { desc } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { ensureDatabaseReady } from "@/lib/db/migrate";
import * as schema from "@/lib/db/schema";
import { requireAuth } from "@/lib/auth/current";
import { SectionHeading } from "@/components/ui";
import { ActionForm } from "@/components/admin/action-form";
import { Field } from "@/components/admin/fields";
import { createTokenAction, revokeTokenAction } from "@/app/(admin)/_actions/admin-actions";
import { Badge } from "@/components/ui/badge";
import { formatRelativeTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "API tokens" };

/** Scopes are stored as JSON; show them the way an operator writes them. */
function labels(raw: string): string {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed.join(", ") : "none";
  } catch {
    return raw || "none";
  }
}

/** An empty allow-list means the token reaches every project. */
function projectScope(raw: string): string {
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return "all projects";
    return parsed.length + " project(s)";
  } catch {
    return "all projects";
  }
}

export default async function TokensPage() {
  await requireAuth({ capability: "token.manage" });
  await ensureDatabaseReady();
  const tokens = await getDb().db.select().from(schema.apiTokens).orderBy(desc(schema.apiTokens.createdAt)).limit(100);

  return (
    <div className="max-w-5xl">
      <SectionHeading level={1} eyebrow="Agents" title="API tokens" description="Scoped bearer tokens for agents. Only a hash is stored; the plaintext is shown once at creation." />
      <div className="mt-8 overflow-x-auto rounded border border-line">
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">API tokens</caption>
          <thead className="bg-surface text-left">
            <tr>
              {["Name", "Prefix", "Scopes", "Projects", "Rate", "Created", "Expires", "State"].map((label) => (
                <th key={label} scope="col" className="border-b border-line px-4 py-3 font-medium text-ink">{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {tokens.map((token) => (
              <tr key={token.id}>
                <th scope="row" className="border-b border-line px-4 py-3 text-left font-normal text-ink">{token.name}</th>
                <td className="border-b border-line px-4 py-3 font-mono text-2xs text-muted">{token.tokenPrefix}</td>
                <td className="border-b border-line px-4 py-3 font-mono text-2xs text-muted">{labels(token.scopesJson)}</td>
                <td className="border-b border-line px-4 py-3 text-muted">{projectScope(token.allowedProjectIdsJson)}</td>
                <td className="border-b border-line px-4 py-3 font-mono text-2xs text-muted">{token.rateLimitPerMinute}/min</td>
                <td className="border-b border-line px-4 py-3 text-muted">{formatRelativeTime(new Date(token.createdAt))}</td>
                <td className="border-b border-line px-4 py-3 text-muted">{token.expiresAt ? new Date(token.expiresAt).toISOString().slice(0, 10) : "never"}</td>
                <td className="border-b border-line px-4 py-3"><Badge tone={token.revokedAt ? "danger" : "success"}>{token.revokedAt ? "revoked" : "active"}</Badge></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <section aria-labelledby="new-token" className="mt-12 max-w-xl">
        <h2 id="new-token" className="text-lg font-semibold text-ink">Issue a token</h2>
        <p className="mt-2 text-sm text-muted">Scopes are comma separated. A token without the auto_apply scope queues mutations as proposals instead of writing directly.</p>
        <ActionForm action={createTokenAction} submitLabel="Create token" className="mt-6 space-y-4">
          <Field label="Name" name="name" required hint="What this agent is for." />
          <Field label="Scopes" name="scopes" hint="e.g. project.read, project.write, proposal.submit" />
          <Field label="Allowed project ids" name="allowedProjectIds" hint="Comma separated. Leave empty to allow every project." />
          <Field label="Rate limit per minute" name="rateLimitPerMinute" defaultValue={60} hint="Requests per minute for this token." />
        </ActionForm>
      </section>

      <section aria-labelledby="revoke" className="mt-12 max-w-xl">
        <h2 id="revoke" className="text-lg font-semibold text-ink">Revoke a token</h2>
        <ActionForm action={revokeTokenAction} submitLabel="Revoke" className="mt-6 space-y-4">
          <Field label="Token id" name="tokenId" required hint="Copy the id from the table above." />
        </ActionForm>
      </section>

      <p className="mt-8 text-xs text-muted">{tokens.length} token{tokens.length === 1 ? "" : "s"}. A token without the auto_apply scope cannot write directly — its mutations queue as proposals.</p>
    </div>
  );
}

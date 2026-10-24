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

export const metadata: Metadata = { title: "Team" };

const ROLE_TONE: Record<string, "success" | "accent" | "neutral" | "warning"> = {
  owner: "success",
  admin: "accent",
  editor: "neutral",
  contributor: "warning",
  viewer: "neutral",
};

export default async function TeamPage() {
  await requireAuth({ capability: "user.manage" });
  await ensureDatabaseReady();
  const db = getDb().db;
  const [users, sessions] = await Promise.all([
    db.select().from(schema.users).orderBy(desc(schema.users.createdAt)).limit(100),
    db.select().from(schema.sessions).orderBy(desc(schema.sessions.lastSeenAt)).limit(100),
  ]);
  const activeSessions = sessions.filter((session) => session.revokedAt === null && session.expiresAt > Date.now());

  return (
    <div className="max-w-5xl">
      <SectionHeading level={1} eyebrow="Access" title="Team" description="Five fixed roles. MFA enrolment and recovery codes are managed per user." />

      <div className="mt-8 overflow-x-auto rounded border border-line">
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">Users and roles</caption>
          <thead className="bg-surface text-left">
            <tr>
              {["Email", "Name", "Role", "MFA", "Last sign-in", "Status"].map((label) => (
                <th key={label} scope="col" className="border-b border-line px-4 py-3 font-medium text-ink">{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {users.map((user) => (
              <tr key={user.id}>
                <th scope="row" className="border-b border-line px-4 py-3 text-left font-normal text-ink">{user.email}</th>
                <td className="border-b border-line px-4 py-3 text-muted">{user.displayName}</td>
                <td className="border-b border-line px-4 py-3"><Badge tone={ROLE_TONE[user.role] ?? "neutral"}>{user.role}</Badge></td>
                <td className="border-b border-line px-4 py-3 text-muted">{user.totpEnabled ? "enrolled" : "not enrolled"}</td>
                <td className="border-b border-line px-4 py-3 text-muted">{user.lastLoginAt ? formatRelativeTime(new Date(user.lastLoginAt)) : "never"}</td>
                <td className="border-b border-line px-4 py-3 text-muted">{user.disabledAt ? "disabled" : "active"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <section aria-labelledby="sessions" className="mt-12">
        <h2 id="sessions" className="text-lg font-semibold text-ink">Active sessions ({activeSessions.length})</h2>
        <ul className="mt-4 divide-y divide-line border-y border-line text-sm">
          {activeSessions.map((session) => (
            <li key={session.id} className="flex items-center justify-between gap-4 py-3">
              <span className="font-mono text-2xs text-muted">{session.id.slice(0, 12)}</span>
              <span className="text-muted">seen {formatRelativeTime(new Date(session.lastSeenAt))}</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-muted">Session revocation and role changes are enforced in the services layer; the inline controls land with the remaining P8 work.</p>
      </section>
    </div>
  );
}

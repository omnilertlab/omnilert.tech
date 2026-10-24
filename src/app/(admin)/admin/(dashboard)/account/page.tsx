import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { ensureDatabaseReady } from "@/lib/db/migrate";
import { users } from "@/lib/db/schema";
import { requireAuth } from "@/lib/auth/current";
import { SectionHeading } from "@/components/ui";
import { Badge } from "@/components/ui/badge";
import { ActionForm } from "@/components/admin/action-form";
import { Field } from "@/components/admin/fields";
import { confirmTotpAction } from "@/app/(admin)/_actions/admin-actions";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Account" };

export default async function AccountPage() {
  const actor = await requireAuth({ capability: "user.manage" });
  await ensureDatabaseReady();
  const rows = actor.userId ? await getDb().db.select().from(users).where(eq(users.id, actor.userId)).limit(1) : [];
  const user = rows[0];
  const recoveryCount = (() => {
    if (!user?.recoveryCodesJson) return 0;
    try {
      const parsed: unknown = JSON.parse(user.recoveryCodesJson);
      return Array.isArray(parsed) ? parsed.length : 0;
    } catch {
      return 0;
    }
  })();

  return (
    <div className="max-w-2xl">
      <SectionHeading level={1} eyebrow="Security" title="Account" description="Password, multi-factor authentication and recovery codes for this operator." />

      <dl className="mt-8 divide-y divide-line border-y border-line text-sm">
        <div className="flex items-center justify-between gap-4 py-3">
          <dt className="text-muted">Email</dt>
          <dd className="text-ink">{user?.email ?? "unknown"}</dd>
        </div>
        <div className="flex items-center justify-between gap-4 py-3">
          <dt className="text-muted">Role</dt>
          <dd><Badge tone="accent">{user?.role ?? actor.role}</Badge></dd>
        </div>
        <div className="flex items-center justify-between gap-4 py-3">
          <dt className="text-muted">Password</dt>
          <dd><Badge tone={user?.passwordHash ? "success" : "warning"}>{user?.passwordHash ? "set" : "not set"}</Badge></dd>
        </div>
        <div className="flex items-center justify-between gap-4 py-3">
          <dt className="text-muted">Authenticator app</dt>
          <dd><Badge tone={user?.totpEnabled ? "success" : "neutral"}>{user?.totpEnabled ? "enrolled" : "not enrolled"}</Badge></dd>
        </div>
        <div className="flex items-center justify-between gap-4 py-3">
          <dt className="text-muted">Recovery codes remaining</dt>
          <dd className="text-ink">{recoveryCount}</dd>
        </div>
      </dl>

      <section aria-labelledby="enrol" className="mt-12">
        <h2 id="enrol" className="text-lg font-semibold text-ink">Confirm an authenticator code</h2>
        <p className="mt-2 text-sm text-muted">
          TOTP secrets are stored only as AES-256-GCM envelopes and recovery codes only as hashes. Enrolment starts from an authenticated session and stays disabled until a code is confirmed, so a failed enrolment cannot lock the owner out.
        </p>
        <ActionForm action={confirmTotpAction} submitLabel="Confirm code" className="mt-6 space-y-4">
          <Field label="Six-digit code" name="code" required hint="From your authenticator app." />
        </ActionForm>
      </section>
    </div>
  );
}

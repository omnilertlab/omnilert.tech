import { AdminShell } from "@/components/admin/admin-shell";
import { requireAuth } from "@/lib/auth/current";
import { getDb } from "@/lib/db";
import { ensureDatabaseReady } from "@/lib/db/migrate";
import { listProposals } from "@/lib/services/proposals";

export const dynamic = "force-dynamic";

export default async function AdminDashboardLayout({ children }: { children: React.ReactNode }) {
  // [SEC-3] the brief's guard: requireAuth() resolves the session (redirecting to
  // /admin/login when there is none) and enforces the dashboard's minimum role.
  const actor = await requireAuth({ minimumRole: "viewer" });
  await ensureDatabaseReady();
  const pending = (await listProposals(getDb().db, { status: "pending", limit: 100 })).length;

  return (
    <AdminShell
      user={{ displayName: actor.session?.displayName ?? actor.label, email: actor.session?.email ?? actor.label, role: actor.role }}
      nav={[
        { label: "Overview", href: "/admin", shortcut: "g d" },
        { label: "Projects", href: "/admin/projects", shortcut: "g p" },
        { label: "Divisions", href: "/admin/divisions", shortcut: "g v" },
        { label: "Media", href: "/admin/media", shortcut: "g m" },
        { label: "Activity", href: "/admin/activity", shortcut: "g a" },
        { label: "Proposals", href: "/admin/proposals", shortcut: "g r", badge: pending },
        { label: "Analytics", href: "/admin/analytics", shortcut: "g y" },
        { label: "Webhooks", href: "/admin/webhooks", shortcut: "g w" },
        { label: "Settings", href: "/admin/settings", shortcut: "g s" },
        { label: "Team", href: "/admin/team", shortcut: "g t" },
        { label: "Account", href: "/admin/account", shortcut: "g u" },
        { label: "API tokens", href: "/admin/tokens", shortcut: "g k" },
        { label: "Dev mailbox", href: "/admin/dev-mailbox", shortcut: "g b" },
      ]}
    >
      {children}
    </AdminShell>
  );
}

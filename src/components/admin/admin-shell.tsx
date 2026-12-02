"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { CommandPalette } from "@/components/admin/command-palette";

export interface AdminNavItem {
  label: string;
  href: string;
  shortcut: string;
  badge?: number | undefined;
}

const COLLAPSE_KEY = "foundry.admin.sidebar.collapsed";

export function AdminShell({
  nav,
  user,
  children,
}: {
  nav: AdminNavItem[];
  user: { displayName: string; email: string; role: string };
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [shortcuts, setShortcuts] = useState(false);

  useEffect(() => {
    setCollapsed(window.localStorage.getItem(COLLAPSE_KEY) === "1");
  }, []);

  useEffect(() => {
    window.localStorage.setItem(COLLAPSE_KEY, collapsed ? "1" : "0");
  }, [collapsed]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const typing = target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
      if (typing) return;
      if (event.key === "[") {
        event.preventDefault();
        setCollapsed((value) => !value);
      }
      if (event.key === "?") {
        event.preventDefault();
        setShortcuts((value) => !value);
      }
      if (event.key === "Escape") setShortcuts(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="min-h-dvh bg-canvas">
      <div className="flex min-h-dvh">
        <aside
          className={cn("sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-line bg-surface md:flex", collapsed ? "w-16" : "w-60")}
          aria-label="Admin navigation"
        >
          <div className="flex h-16 items-center justify-between border-b border-line px-4">
            {collapsed ? null : <span className="text-xs font-semibold uppercase tracking-widest text-ink">Control</span>}
            <button
              type="button"
              onClick={() => setCollapsed((value) => !value)}
              aria-pressed={collapsed}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              className="rounded border border-line px-2 py-1 text-xs text-muted hover:text-ink"
            >
              [
            </button>
          </div>
          <nav className="flex-1 overflow-y-auto p-2">
            <ul className="space-y-1">
              {nav.map((item) => {
                const active = pathname === item.href || (item.href !== "/admin" && pathname.startsWith(item.href));
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      title={item.label}
                      className={cn(
                        "flex items-center justify-between gap-2 rounded px-3 py-2 text-sm",
                        active ? "bg-canvas text-ink" : "text-muted hover:bg-canvas hover:text-ink",
                      )}
                    >
                      <span className={cn(collapsed && "sr-only")}>{item.label}</span>
                      {!collapsed ? <span className="font-mono text-2xs text-muted">{item.shortcut}</span> : null}
                      {typeof item.badge === "number" && item.badge > 0 ? (
                        <span className="rounded bg-accent px-2 py-0 text-2xs font-medium text-canvas">{item.badge}</span>
                      ) : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
          <div className="border-t border-line p-3 text-xs text-muted">
            {collapsed ? null : (
              <>
                <p className="text-ink">{user.displayName}</p>
                <p className="mt-0.5 truncate">{user.email}</p>
                <p className="mt-1 uppercase tracking-widest">{user.role}</p>
              </>
            )}
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="surface-blur sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-line bg-canvas/90 px-6 backdrop-blur">
            <CommandPalette label="Search console" items={nav.map((item) => ({ label: item.label, href: item.href, group: "Console", hint: item.shortcut }))} />
            <nav aria-label="Breadcrumb" className="truncate text-sm text-muted">
              {pathname.split("/").filter(Boolean).map((segment, index, all) => (
                <span key={segment + index}>
                  {index > 0 ? <span aria-hidden="true" className="px-2">/</span> : null}
                  <span className={index === all.length - 1 ? "text-ink" : undefined}>{segment}</span>
                </span>
              ))}
            </nav>
            <button
              type="button"
              onClick={() => setShortcuts(true)}
              className="rounded border border-line px-2 py-1 font-mono text-xs text-muted hover:text-ink"
            >
              ?
            </button>
          </header>
          <main id="main" className="flex-1 px-6 py-8">
            {children}
          </main>
        </div>
      </div>

      {shortcuts ? (
        <div role="dialog" aria-modal="true" aria-label="Keyboard shortcuts" className="fixed inset-0 z-50 flex items-center justify-center bg-canvas/80 p-6">
          <div className="w-full max-w-lg rounded border border-line bg-surface p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-ink">Keyboard shortcuts</h2>
              <button type="button" onClick={() => setShortcuts(false)} className="text-sm text-muted hover:text-ink">Close</button>
            </div>
            <dl className="mt-4 space-y-2 text-sm">
              {[
                ["[", "Toggle sidebar"],
                ["g d", "Overview"],
                ["g p", "Projects"],
                ["g m", "Media"],
                ["g a", "Activity"],
                ["g s", "Settings"],
                ["c", "New project"],
                ["/", "Focus search"],
                ["?", "This dialog"],
              ].map(([key, description]) => (
                <div key={key} className="flex items-center justify-between border-b border-line pb-2">
                  <dt className="font-mono text-xs text-muted">{key}</dt>
                  <dd className="text-ink">{description}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      ) : null}
    </div>
  );
}

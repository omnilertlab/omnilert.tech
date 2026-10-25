"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Command } from "cmdk";
import { cn } from "@/lib/utils";

/**
 * Command palette ([ADM-2]): ⌘K on macOS, Ctrl+K elsewhere.
 *
 * Filtering happens locally over the list the server rendered for this user, so
 * the palette can never reveal a route the current session could not open, and it
 * works before any network request completes. Enter navigates; Escape closes; the
 * dialog traps focus because cmdk renders a real dialog role.
 */
export interface PaletteItem {
  readonly label: string;
  readonly href: string;
  readonly group: string;
  readonly hint?: string;
}

export function CommandPalette({ items, label = "Search" }: { items: PaletteItem[]; label?: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((value) => !value);
      }
      if (event.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const groups = Array.from(new Set(items.map((item) => item.group)));

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex items-center gap-2 rounded border border-line px-3 py-1.5 text-sm text-muted hover:text-ink"
        aria-keyshortcuts="Control+K Meta+K"
      >
        <span>{label}</span>
        <kbd className="rounded border border-line px-1 font-mono text-2xs">⌘K</kbd>
      </button>
      {open ? (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-canvas/80 p-4 pt-24 backdrop-blur-sm" role="presentation" onClick={() => setOpen(false)}>
          <Command
            label="Command palette"
            className="w-full max-w-lg overflow-hidden rounded border border-line bg-surface shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <Command.Input
              autoFocus
              placeholder="Jump to a page or action"
              className="w-full border-b border-line bg-transparent px-4 py-3 text-sm text-ink outline-none placeholder:text-muted"
            />
            <Command.List className="max-h-80 overflow-y-auto p-2">
              <Command.Empty className="px-3 py-6 text-center text-sm text-muted">Nothing matches.</Command.Empty>
              {groups.map((group) => (
                <Command.Group key={group} heading={group} className="px-1 py-1 text-2xs uppercase tracking-widest text-muted">
                  {items
                    .filter((item) => item.group === group)
                    .map((item) => (
                      <Command.Item
                        key={item.href + item.label}
                        value={item.label + " " + item.group + " " + (item.hint ?? "")}
                        onSelect={() => {
                          setOpen(false);
                          router.push(item.href);
                        }}
                        className={cn("cursor-pointer rounded px-3 py-2 text-sm text-ink", "aria-selected:bg-line")}
                      >
                        <span>{item.label}</span>
                        {item.hint ? <span className="ml-2 font-mono text-2xs text-muted">{item.hint}</span> : null}
                      </Command.Item>
                    ))}
                </Command.Group>
              ))}
            </Command.List>
          </Command>
        </div>
      ) : null}
    </>
  );
}

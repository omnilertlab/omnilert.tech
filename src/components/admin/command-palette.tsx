"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Command } from "cmdk";
import { Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { buttonStyles } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";

export interface PaletteItem {
  readonly label: string;
  readonly href: string;
  readonly group: string;
  readonly hint?: string;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

export function CommandPalette({ items, label = "Search" }: { items: PaletteItem[]; label?: string }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((value) => !value);
        return;
      }
      if (event.key === "/" && !event.metaKey && !event.ctrlKey && !event.altKey && !isEditableTarget(event.target)) {
        event.preventDefault();
        setOpen(true);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const groups = Array.from(new Set(items.map((item) => item.group)));

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        className={buttonStyles("ghost", "sm", "px-2 md:px-3")}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-keyshortcuts="Control+K Meta+K /"
      >
        <Search aria-hidden="true" className="size-4" strokeWidth={1.75} />
        <span>{label}</span>
        <kbd className="hidden rounded border border-border px-1 font-mono text-2xs text-muted-foreground md:inline">⌘K</kbd>
      </button>
      <Modal
        open={open}
        onOpenChange={setOpen}
        title="Command palette"
        description="Search pages and destinations, then press Enter to open the selected result."
        closeLabel="Close command palette"
        className="top-16 max-w-2xl"
        initialFocusRef={inputRef}
        returnFocusRef={triggerRef}
      >
        <Command label="Search pages and destinations" className="flex min-h-0 flex-1 flex-col">
          <div className="border-b border-border px-5 py-4">
            <Command.Input
              ref={inputRef}
              aria-label="Search pages and destinations"
              placeholder="Jump to a page or action"
              className="h-11 w-full bg-transparent text-base text-foreground placeholder:text-muted-foreground md:text-sm"
            />
          </div>
          <Command.List className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
            <Command.Empty className="px-3 py-10 text-center text-sm text-muted-foreground">No matching pages or destinations.</Command.Empty>
            {groups.map((group) => (
              <Command.Group
                key={group}
                heading={group}
                className="px-1 py-1 font-mono text-micro uppercase text-muted-foreground"
              >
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
                      className={cn(
                        "flex min-h-11 cursor-pointer items-center justify-between gap-4 rounded-md px-3 py-2 text-sm text-foreground",
                        "aria-selected:bg-surface-subtle",
                      )}
                    >
                      <span className="min-w-0 truncate">{item.label}</span>
                      {item.hint ? <span className="shrink-0 font-mono text-2xs text-muted-foreground">{item.hint}</span> : null}
                    </Command.Item>
                  ))}
              </Command.Group>
            ))}
          </Command.List>
          <div className="flex items-center justify-between gap-4 border-t border-border px-5 py-3 font-mono text-2xs text-muted-foreground">
            <span>↑↓ Navigate</span>
            <span>↵ Open · esc Close</span>
          </div>
        </Command>
      </Modal>
    </>
  );
}

"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu } from "lucide-react";
import { cn } from "@/lib/utils";
import { buttonStyles } from "@/components/ui/button";
import { Container } from "@/components/ui/section";
import { Modal } from "@/components/ui/dialog";
import { ThemeToggle } from "./theme-toggle";

export interface NavItem {
  label: string;
  href: string;
}

export interface SiteHeaderProps {
  studioName: string;
  nav: NavItem[];
  className?: string;
}

export function SiteHeader({ studioName, nav, className }: SiteHeaderProps) {
  const pathname = usePathname();
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className={cn("surface-blur sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur", className)}>
      <Container className="flex h-16 items-center justify-between gap-4">
        <Link
          href="/"
          className="inline-flex min-h-11 min-w-0 items-center gap-3 text-sm font-semibold tracking-tight text-foreground"
          aria-label={studioName + " home"}
        >
          <img src="/icon.svg" alt="" aria-hidden="true" className="size-7 shrink-0 rounded-sm" />
          <span className="truncate">{studioName}</span>
        </Link>

        <nav aria-label="Primary" className="hidden items-center gap-1 lg:flex">
          {nav.map((item) => {
            const active = pathname === item.href || pathname.startsWith(item.href + "/");
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-11 items-center rounded-md px-3 text-sm transition-colors duration-fast",
                  active ? "bg-surface-subtle text-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-1">
          <Link href="/search" className={buttonStyles("ghost", "sm", "px-2 md:px-3")}>
            Search
          </Link>
          <ThemeToggle />
          <button
            ref={menuButtonRef}
            type="button"
            onClick={() => setMenuOpen(true)}
            className={buttonStyles("ghost", "sm", "gap-2 px-2 lg:hidden")}
            aria-haspopup="dialog"
            aria-expanded={menuOpen}
          >
            <Menu aria-hidden="true" className="size-4" />
            <span>Menu</span>
          </button>
        </div>
      </Container>

      <Modal
        open={menuOpen}
        onOpenChange={setMenuOpen}
        title="Navigation menu"
        description={"Browse " + studioName + "'s public pages."}
        closeLabel="Close navigation menu"
        className="top-16 max-w-md"
        returnFocusRef={menuButtonRef}
      >
        <nav aria-label="Mobile primary" className="min-h-0 flex-1 overflow-y-auto p-3">
          {nav.map((item) => {
            const active = pathname === item.href || pathname.startsWith(item.href + "/");
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-12 items-center rounded-md px-4 text-base transition-colors",
                  active ? "bg-surface-subtle text-foreground" : "text-muted-foreground hover:bg-surface-subtle hover:text-foreground",
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </Modal>
    </header>
  );
}

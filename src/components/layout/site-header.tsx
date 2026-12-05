"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { buttonStyles } from "@/components/ui/button";
import { Container } from "@/components/ui/section";

export interface NavItem {
  label: string;
  href: string;
}

export interface SiteHeaderProps {
  studioName: string;
  tagline: string;
  supportEmail: string;
  nav: NavItem[];
  className?: string;
}

export function SiteHeader({ studioName, tagline, supportEmail, nav, className }: SiteHeaderProps) {
  const pathname = usePathname();
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const wasOpenRef = useRef(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!menuOpen) return;
    closeButtonRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [menuOpen]);

  useEffect(() => {
    if (!menuOpen && wasOpenRef.current) menuButtonRef.current?.focus();
    wasOpenRef.current = menuOpen;
  }, [menuOpen]);

  return (
    <header className={cn("sticky top-0 z-40 bg-void", className)}>
      <Container className="flex h-18 items-center gap-4">
        <div className="flex flex-1 items-center">
          <Link
            href="/"
            className="inline-flex min-h-11 min-w-0 items-center gap-3 text-sm font-semibold tracking-tight text-foreground"
            aria-label={studioName + " home"}
          >
            <img src="/icon.svg" alt="" aria-hidden="true" className="size-7 shrink-0 rounded-sm" />
            <span className="truncate">{studioName}</span>
          </Link>
        </div>

        <p className="hidden max-w-64 justify-self-center truncate text-sm text-muted-foreground lg:block xl:max-w-md">{tagline}</p>

        <div className="flex flex-1 items-center justify-end gap-2">
          <Link href={"mailto:" + supportEmail} className={buttonStyles("primary", "sm")}>
            Contact
          </Link>
          <button
            ref={menuButtonRef}
            type="button"
            onClick={() => setMenuOpen(true)}
            className="inline-flex min-h-11 min-w-11 flex-col items-center justify-center gap-1.5 rounded-none px-3"
            aria-haspopup="dialog"
            aria-expanded={menuOpen}
            aria-controls="site-menu-overlay"
            aria-label="Open navigation menu"
          >
            <span aria-hidden="true" className="block h-px w-3.5 bg-frost" />
            <span aria-hidden="true" className="block h-px w-3.5 bg-frost" />
          </button>
        </div>
      </Container>

      {menuOpen ? (
        <div
          id="site-menu-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
          data-state="open"
          className="editorial-dialog-overlay fixed inset-0 z-50 flex flex-col bg-void"
        >
          <Container className="flex h-18 shrink-0 items-center justify-between gap-4">
            <Link
              href="/"
              onClick={() => setMenuOpen(false)}
              className="inline-flex min-h-11 min-w-0 items-center gap-3 text-sm font-semibold tracking-tight text-foreground"
              aria-label={studioName + " home"}
            >
              <img src="/icon.svg" alt="" aria-hidden="true" className="size-7 shrink-0 rounded-sm" />
              <span className="truncate">{studioName}</span>
            </Link>
            <button
              ref={closeButtonRef}
              type="button"
              onClick={() => setMenuOpen(false)}
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-none px-3 text-sm text-muted-foreground transition-colors hover:text-foreground"
              aria-label="Close navigation menu"
            >
              Close
            </button>
          </Container>
          <Container className="flex min-h-0 flex-1 flex-col justify-center">
            <nav aria-label="Primary" className="flex flex-col">
              {nav.map((item) => {
                const active = pathname === item.href || pathname.startsWith(item.href + "/");
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMenuOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex min-h-12 items-center border-t border-border py-4 text-heading-sm font-medium tracking-tight transition-colors",
                      active ? "text-frost" : "text-muted-foreground hover:text-frost",
                    )}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
            <p className="mt-12 border-t border-border pt-6 text-xs text-graphite-text">
              © {new Date().getFullYear()} {studioName} · {supportEmail}
            </p>
          </Container>
        </div>
      ) : null}
    </header>
  );
}

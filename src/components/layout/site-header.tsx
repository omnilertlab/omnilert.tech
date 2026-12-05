"use client";

import { useCallback, useEffect, useRef, useState } from "react";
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

/** Exit fade length (ms); matches editorial-dialog-out (160ms) + margin. */
const MENU_CLOSE_MS = 180;

type MenuState = "closed" | "open" | "closing";

export function SiteHeader({ studioName, tagline, supportEmail, nav, className }: SiteHeaderProps) {
  const pathname = usePathname();
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const wasMountedRef = useRef(false);
  const [menuState, setMenuState] = useState<MenuState>("closed");
  const [docked, setDocked] = useState(false);

  const menuMounted = menuState !== "closed";
  const menuOpen = menuState === "open";
  const menuClosing = menuState === "closing";

  const requestClose = useCallback(() => {
    setMenuState((state) => {
      if (state !== "open") return state;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return "closed";
      return "closing";
    });
  }, []);

  // Closing state: the overlay fades out, then unmounts.
  useEffect(() => {
    if (menuState !== "closing") return;
    const timer = window.setTimeout(() => setMenuState("closed"), MENU_CLOSE_MS);
    return () => window.clearTimeout(timer);
  }, [menuState]);

  // Docked state: hairline appears past 24px of scroll; the header never hides.
  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      setDocked(window.scrollY > 24);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    // Focus the first link; Escape closes.
    navRef.current?.querySelector("a")?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") requestClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [menuOpen, requestClose]);

  // Body scroll locks while the overlay is mounted.
  useEffect(() => {
    if (!menuMounted) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [menuMounted]);

  useEffect(() => {
    if (!menuMounted && wasMountedRef.current) menuButtonRef.current?.focus();
    wasMountedRef.current = menuMounted;
  }, [menuMounted]);

  return (
    <header className={cn("site-header sticky top-0 z-40 bg-void", docked && "site-header--docked", className)}>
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

        {/* Short seed tagline fits the centre column at every width it shows
            (AD-82): the 105-char tagline truncated with an ellipsis at 1920px.
            truncate + min-w-0 stay as a safety net, never as the plan. */}
        <p className="hidden min-w-0 justify-self-center truncate text-sm text-muted-foreground lg:block">{tagline}</p>

        <div className="flex flex-1 items-center justify-end gap-2">
          <Link href={"mailto:" + supportEmail} className={buttonStyles("primary", "sm")}>
            Contact
          </Link>
          <button
            ref={menuButtonRef}
            type="button"
            onClick={() => setMenuState("open")}
            className="inline-flex min-h-11 min-w-11 flex-col items-center justify-center gap-1.5 rounded-none px-3"
            aria-haspopup="dialog"
            aria-expanded={menuMounted}
            aria-controls="site-menu-overlay"
            aria-label="Open navigation menu"
          >
            <span aria-hidden="true" className="block h-px w-3.5 bg-frost" />
            <span aria-hidden="true" className="block h-px w-3.5 bg-frost" />
          </button>
        </div>
      </Container>

      {menuMounted ? (
        <div
          id="site-menu-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
          data-state={menuClosing ? "closed" : "open"}
          className={cn("editorial-dialog-overlay fixed inset-0 z-50 flex flex-col bg-void", menuClosing && "menu-overlay--closing")}
        >
          <Container className="flex h-18 shrink-0 items-center justify-between gap-4">
            <Link
              href="/"
              onClick={requestClose}
              className="inline-flex min-h-11 min-w-0 items-center gap-3 text-sm font-semibold tracking-tight text-foreground"
              aria-label={studioName + " home"}
            >
              <img src="/icon.svg" alt="" aria-hidden="true" className="size-7 shrink-0 rounded-sm" />
              <span className="truncate">{studioName}</span>
            </Link>
            <button
              type="button"
              onClick={requestClose}
              className="relative inline-flex min-h-11 min-w-11 items-center justify-center rounded-none px-3"
              aria-label="Close navigation menu"
            >
              <span aria-hidden="true" className="menu-close-line menu-close-line--a" />
              <span aria-hidden="true" className="menu-close-line menu-close-line--b" />
            </button>
          </Container>
          <Container className="flex min-h-0 flex-1 flex-col justify-center overflow-x-clip">
            <nav ref={navRef} aria-label="Primary" className="flex flex-col">
              {nav.map((item, index) => {
                const active = pathname === item.href || pathname.startsWith(item.href + "/");
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={requestClose}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex min-h-12 items-center gap-4 border-t border-border py-4 text-heading-sm font-medium tracking-tight transition-colors",
                      active ? "text-frost" : "text-muted-foreground hover:text-frost",
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className="menu-link-index shrink-0 font-mono text-xs text-graphite-text"
                      data-i={index}
                    >
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <span className="menu-link-mask">
                      <span className="menu-link-inner" data-i={index}>
                        {item.label}
                      </span>
                    </span>
                  </Link>
                );
              })}
            </nav>
            <p className="menu-overlay-footer mt-12 border-t border-border pt-6 text-xs text-graphite-text">
              © {new Date().getFullYear()} {studioName} · {supportEmail}
            </p>
          </Container>
        </div>
      ) : null}
    </header>
  );
}

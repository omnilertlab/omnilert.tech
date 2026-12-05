"use client";

import { usePathname, useRouter } from "next/navigation";
import { startTransition, useEffect, useState, type ReactNode } from "react";

/**
 * Route transition shell (AD-82).
 *
 * Two parts, both dependency-free and SSR-safe:
 *
 * 1. View Transitions via the browser API. A capture-phase document listener
 *    wraps internal link clicks in `document.startViewTransition` + a React
 *    transition, so the old page crossfades into the new one. Next's <Link>
 *    respects the preventDefault and does not double-navigate. Browsers
 *    without the API fall through to plain <Link> navigation (today's
 *    behaviour). File, API, hash, external, new-tab and modified-click links
 *    are left alone. The page group is named in CSS
 *    (.page-transition-group { view-transition-name: page }), so the header
 *    and footer stay put while only the page crossfades (see the
 *    ::view-transition rules in globals.css).
 *
 *    The React <ViewTransition> component was evaluated first and REJECTED:
 *    it 500s every public page on the dev server ("Element type is invalid
 *    ... got: undefined" — the component is a symbol the server renderer
 *    does not accept), and Next's own docs call the enabling flag
 *    experimental and not recommended for production. The browser API needs
 *    no flag, no component, and no new dependency.
 *
 * 2. Entrance gate. The mount entrances (hero-fade, hero-word, reveal)
 *    start at opacity 0, so a View Transition snapshot of a freshly mounted
 *    page would be dim and the transition would reproduce the old dim blink.
 *    After the first client-side navigation the gate sets data-entered and
 *    globals.css suppresses the entrances, so the new page snapshots at full
 *    brightness and the crossfade carries the motion. First load keeps the
 *    entrances. The pathname comparison uses React's documented
 *    adjust-state-during-render pattern, so the committed tree already
 *    carries the flag before the browser snapshots it. Trade-off, recorded:
 *    after a client-side navigation the directory grid/table toggle also
 *    loses its 220ms fade (the toggle still swaps instantly); on first load
 *    it keeps the fade.
 */
export function PageTransition({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [prevPath, setPrevPath] = useState(pathname);
  const [entered, setEntered] = useState(false);
  if (prevPath !== pathname) {
    setPrevPath(pathname);
    setEntered(true);
  }

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as HTMLElement | null)?.closest?.("a");
      if (!anchor) return;
      const href = anchor.getAttribute("href");
      if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:")) return;
      if (anchor.target === "_blank" || anchor.hasAttribute("download")) return;
      if (/\/api\//.test(href) || /\.(md|txt|xml|svg|png|jpg|jpeg|gif|webp|avif|ico|css|js|map|json|webmanifest)([?#]|$)/.test(href)) return;
      let url: URL;
      try {
        url = new URL(href, window.location.href);
      } catch {
        return;
      }
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      if (typeof document.startViewTransition !== "function") return;
      event.preventDefault();
      document.startViewTransition(() => {
        startTransition(() => {
          router.push(url.pathname + url.search + url.hash);
        });
      });
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [router]);

  return (
    <div className="page-transition-group" data-entered={entered ? "true" : "false"}>
      {children}
    </div>
  );
}

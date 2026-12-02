"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";

export interface EcosystemDivision {
  slug: string;
  name: string;
  shortName: string;
}

export function EcosystemSwitcher({ divisions }: { divisions: EcosystemDivision[] }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const railRef = useRef<HTMLDivElement>(null);
  const markerRef = useRef<HTMLSpanElement>(null);
  const linkRefs = useRef<(HTMLAnchorElement | null)[]>([]);
  const requested = searchParams.get("division");
  const items = [{ slug: "all", label: "All", href: "/projects" }, ...divisions.map((division) => ({
    slug: division.slug,
    label: division.shortName,
    href: "/projects?division=" + division.slug,
  }))];
  const activeIndex = pathname === "/projects"
    ? requested
      ? items.findIndex((item) => item.slug === requested)
      : 0
    : -1;
  const [focusIndex, setFocusIndex] = useState(Math.max(0, activeIndex));

  useEffect(() => setFocusIndex(Math.max(0, activeIndex)), [activeIndex]);

  useEffect(() => {
    const rail = railRef.current;
    const marker = markerRef.current;
    const activeLink = linkRefs.current[activeIndex];
    if (!rail || !marker || !activeLink) return;

    function positionMarker() {
      if (!rail || !marker || !activeLink) return;
      const railBox = rail.getBoundingClientRect();
      const linkBox = activeLink.getBoundingClientRect();
      const x = linkBox.left - railBox.left;
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      marker.getAnimations().forEach((animation) => animation.cancel());
      marker.animate(
        [
          { transform: "translateX(0) scaleX(0)", opacity: 0 },
          { transform: `translateX(${x}px) scaleX(${linkBox.width})`, opacity: 1 },
        ],
        { duration: reduced ? 0 : 200, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "both" },
      );
    }

    positionMarker();
    const observer = new ResizeObserver(positionMarker);
    observer.observe(rail);
    observer.observe(activeLink);
    return () => observer.disconnect();
  }, [activeIndex, items.length]);

  function moveFocus(event: React.KeyboardEvent<HTMLElement>) {
    let next = focusIndex;
    if (event.key === "ArrowRight") next = (focusIndex + 1) % items.length;
    else if (event.key === "ArrowLeft") next = (focusIndex - 1 + items.length) % items.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = items.length - 1;
    else return;
    event.preventDefault();
    setFocusIndex(next);
    linkRefs.current[next]?.focus();
  }

  return (
    <nav aria-label="Ecosystem" className="surface-blur border-b border-border bg-background/95 backdrop-blur" onKeyDown={moveFocus}>
      <div className="mx-auto max-w-public">
        <div className="scroll-region overflow-x-auto" tabIndex={0} aria-label="Scroll ecosystem divisions">
          <div ref={railRef} className="relative flex min-w-max items-center gap-1 px-6 py-2 md:px-8">
            <span
              ref={markerRef}
              aria-hidden="true"
              className="pointer-events-none absolute left-0 top-2 h-9 w-px origin-left rounded-full bg-foreground opacity-0"
            />
            {items.map((item, index) => {
              const active = index === activeIndex;
              return (
                <Link
                  key={item.slug}
                  ref={(element) => { linkRefs.current[index] = element; }}
                  href={item.href}
                  tabIndex={index === focusIndex ? 0 : -1}
                  aria-current={active ? "page" : undefined}
                  onFocus={() => setFocusIndex(index)}
                  className={cn(
                    "relative z-10 inline-flex h-11 items-center rounded-full px-4 font-mono text-xs transition-colors duration-fast ease-out",
                    active ? "text-background" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </div>
        </div>
      </div>
    </nav>
  );
}

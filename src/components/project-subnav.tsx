"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Sticky scroll-spy sub-nav ([PUB-4]).
 *
 * The brief names seven sections. The previous version rendered five labels that
 * did not match it and offered no keyboard affordance beyond the links, so a
 * keyboard user had to tab through every entry to reach the last one. It now
 * renders what the brief lists, keeps a single roving tab stop, and moves with
 * Arrow/Home/End as a tablist.
 */

export interface SubnavItem {
  id: string;
  label: string;
}

export function ProjectSubnav({ items }: { items: SubnavItem[] }) {
  const [active, setActive] = useState(items[0]?.id ?? "");
  const [focusIndex, setFocusIndex] = useState(0);
  const listRef = useRef<HTMLUListElement | null>(null);

  useEffect(() => {
    const sections = items
      .map((item) => document.getElementById(item.id))
      .filter((element): element is HTMLElement => element !== null);
    if (sections.length === 0) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        const first = visible[0];
        if (first) setActive(first.target.id);
      },
      { rootMargin: "-30% 0px -60% 0px", threshold: [0, 1] },
    );
    for (const section of sections) observer.observe(section);
    return () => observer.disconnect();
  }, [items]);

  const focusAt = (index: number): void => {
    const clamped = Math.min(items.length - 1, Math.max(0, index));
    setFocusIndex(clamped);
    const links = listRef.current?.querySelectorAll<HTMLAnchorElement>("a");
    links?.[clamped]?.focus();
  };

  if (items.length === 0) return null;

  return (
    <nav aria-label="Project sections" className="sticky top-16 z-30 border-b border-line bg-canvas/95 backdrop-blur">
      <ul
        ref={listRef}
        role="tablist"
        aria-label="Project sections"
        onKeyDown={(event) => {
          if (event.key === "ArrowRight" || event.key === "ArrowDown") {
            event.preventDefault();
            focusAt(focusIndex + 1);
          } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
            event.preventDefault();
            focusAt(focusIndex - 1);
          } else if (event.key === "Home") {
            event.preventDefault();
            focusAt(0);
          } else if (event.key === "End") {
            event.preventDefault();
            focusAt(items.length - 1);
          }
        }}
        className="scroll-region mx-auto flex w-full max-w-6xl gap-6 overflow-x-auto px-6 py-3" tabIndex={0}
      >
        {items.map((item, index) => (
          <li key={item.id} role="presentation">
            <a
              href={"#" + item.id}
              role="tab"
              aria-selected={active === item.id}
              aria-current={active === item.id ? "location" : undefined}
              tabIndex={index === focusIndex ? 0 : -1}
              onFocus={() => setFocusIndex(index)}
              className={cn(
                "whitespace-nowrap text-xs font-medium uppercase tracking-widest transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                active === item.id ? "text-ink" : "text-muted hover:text-ink",
              )}
            >
              {item.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

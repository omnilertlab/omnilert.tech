"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

export interface SubnavItem {
  id: string;
  label: string;
}

export function ProjectSubnav({ items }: { items: SubnavItem[] }) {
  const [active, setActive] = useState(items[0]?.id ?? "");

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

  return (
    <nav aria-label="Project sections" className="sticky top-16 z-30 border-b border-line bg-canvas/95 backdrop-blur">
      <ul className="mx-auto flex w-full max-w-6xl gap-6 overflow-x-auto px-6 py-3">
        {items.map((item) => (
          <li key={item.id}>
            <a
              href={"#" + item.id}
              aria-current={active === item.id ? "location" : undefined}
              className={cn(
                "whitespace-nowrap text-xs font-medium uppercase tracking-widest transition-colors",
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

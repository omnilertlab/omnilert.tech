"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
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
  const [indicator, setIndicator] = useState({ x: 0, scale: 0, ready: false });
  const listRef = useRef<HTMLUListElement | null>(null);
  const indicatorRef = useRef<HTMLLIElement | null>(null);
  // AD-80: a clicked tab is authoritative. The scroll-spy recomputes from
  // section geometry on scroll, and on a short page (empty docs/releases/
  // roadmap/ecosystem sections) the target section can never scroll up to the
  // activation line — the spy would revert the click as the smooth scroll
  // runs. Suppress spy updates briefly after a click so the chosen tab sticks.
  const suppressSpyUntilRef = useRef(0);

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const links = Array.from(list.querySelectorAll<HTMLAnchorElement>("a"));
    const selected = links.find((link) => link.dataset.sectionId === active);
    if (!selected) return;

    const measure = () => {
      const width = list.clientWidth;
      if (width === 0) return;
      setIndicator({ x: selected.offsetLeft, scale: selected.offsetWidth / width, ready: true });
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    for (const link of links) observer.observe(link);
    return () => observer.disconnect();
  }, [active, items]);

  // The indicator position is dynamic (measured pixels), so no data attribute
  // can carry it. It is applied through the CSSOM in an effect (AD-82): a
  // React style prop would render an inline style attribute, which the
  // production CSP (style-src 'self') blocks and logs as a console error.
  // CSSOM writes are not governed by CSP. The class defaults to hidden.
  useLayoutEffect(() => {
    const node = indicatorRef.current;
    if (!node) return;
    node.style.transform = `translate3d(${indicator.x}px, 0, 0) scaleX(${indicator.scale})`;
    node.style.visibility = indicator.ready ? "visible" : "hidden";
  }, [indicator]);

  useEffect(() => {
    const sections = items
      .map((item) => document.getElementById(item.id))
      .filter((element): element is HTMLElement => element !== null);
    const first = sections[0];
    if (!first) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      if (performance.now() < suppressSpyUntilRef.current) return;
      const rootStyle = getComputedStyle(document.documentElement);
      const sectionStyle = getComputedStyle(first);
      const activationLine = Number.parseFloat(rootStyle.scrollPaddingTop) + Number.parseFloat(sectionStyle.scrollMarginTop);
      let current = first;
      let currentTop = Number.NEGATIVE_INFINITY;
      for (const section of sections) {
        const top = section.getBoundingClientRect().top;
        if (top <= activationLine + 1 && top >= currentTop) {
          current = section;
          currentTop = top;
        }
      }
      setActive(current.id);
    };
    const schedule = () => {
      if (frame === 0) frame = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      if (frame !== 0) window.cancelAnimationFrame(frame);
    };
  }, [items]);

  const focusAt = (index: number): void => {
    const clamped = Math.min(items.length - 1, Math.max(0, index));
    setFocusIndex(clamped);
    const links = listRef.current?.querySelectorAll<HTMLAnchorElement>("a");
    links?.[clamped]?.focus();
  };

  if (items.length === 0) return null;

  return (
    <nav aria-label="Project sections" className="surface-blur sticky top-32 z-30 border-b border-line bg-canvas/95 backdrop-blur">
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
        className="scroll-region relative mx-auto flex w-full max-w-6xl gap-6 overflow-x-auto px-6 py-3" tabIndex={0}
      >
        <li
          role="presentation"
          aria-hidden="true"
          data-testid="project-section-indicator"
          className="project-section-indicator"
          ref={indicatorRef}
        />
        {items.map((item, index) => (
          <li key={item.id} role="presentation">
            <a
              href={"#" + item.id}
              data-section-id={item.id}
              role="tab"
              aria-selected={active === item.id}
              aria-current={active === item.id ? "location" : undefined}
              tabIndex={index === focusIndex ? 0 : -1}
              onFocus={() => setFocusIndex(index)}
              onClick={() => {
                setActive(item.id);
                suppressSpyUntilRef.current = performance.now() + 1500;
              }}
              className={cn(
                "inline-flex min-h-11 items-center whitespace-nowrap text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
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

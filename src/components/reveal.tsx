"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface RevealProps {
  as?: "div" | "section" | "article" | "li";
  className?: string;
  /** Stagger index; capped at 5 (first 6 siblings staggered). */
  index?: number;
  id?: string;
  "aria-labelledby"?: string;
  "data-testid"?: string;
  "data-project-slug"?: string;
  children: ReactNode;
}

/**
 * Scroll reveal (AD-81): fade-rise once via IntersectionObserver.
 * The base state is the final state, so content stays visible with JS
 * disabled or before the observer fires; `.reveal--in` starts the
 * 600ms CSS entrance. Reduced motion renders the final state at once.
 */
export function Reveal({ as = "div", className, index = 0, children, ...rest }: RevealProps) {
  const elementRef = useRef<HTMLElement | null>(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const element = elementRef.current;
    if (!element) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setInView(true);
      return;
    }
    if (typeof IntersectionObserver === "undefined") {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setInView(true);
          observer.disconnect();
        }
      },
      { threshold: 0.1, rootMargin: "0px 0px -8% 0px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const Tag = as as "div";
  const capped = Math.min(Math.max(index, 0), 5);
  return (
    <Tag
      ref={(node: HTMLElement | null) => {
        elementRef.current = node;
      }}
      // Stagger index is a data attribute (AD-82): an inline style would be
      // blocked by the production CSP (style-src 'self') and log a console
      // error per element. globals.css maps data-i to --i.
      data-i={capped}
      className={cn("reveal", inView ? "reveal--in" : undefined, className)}
      {...rest}
    >
      {children}
    </Tag>
  );
}

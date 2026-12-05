import { useCallback, useEffect, useRef, useState } from "react";

function formatNumber(value: number): string {
  return Math.round(value).toLocaleString("en-US");
}

/**
 * Stat count-up (AD-81, `count` mode only; `roll` mode rejected).
 * Renders the final value until the element scrolls into view, then
 * animates 0 -> target over ~1.4s with a cubic ease-out via rAF.
 * Reduced motion (or no IntersectionObserver) leaves the final value
 * in place. No new dependency: plain rAF + IntersectionObserver.
 */
export function useCountUp(
  target: number,
  duration = 1400,
): { ref: (node: HTMLElement | null) => void; text: string } {
  const elementRef = useRef<HTMLElement | null>(null);
  const startedRef = useRef(false);
  const [text, setText] = useState(() => formatNumber(target));

  const ref = useCallback((node: HTMLElement | null) => {
    elementRef.current = node;
  }, []);

  useEffect(() => {
    const element = elementRef.current;
    if (!element || startedRef.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries[0]?.isIntersecting || startedRef.current) return;
        startedRef.current = true;
        observer.disconnect();
        const start = performance.now();
        const tick = (now: number) => {
          const progress = Math.min(1, (now - start) / duration);
          const eased = 1 - Math.pow(1 - progress, 3);
          setText(formatNumber(target * eased));
          if (progress < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      },
      { threshold: 0.2 },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [target, duration]);

  return { ref, text };
}

"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Crimson scroll-progress hairline for long docs pages (AD-81, item 9).
 * Fixed at the viewport top, transform-only (scaleX), rAF-throttled;
 * adds no layout shift. Renders nothing when the user prefers reduced
 * motion. Docs pages only — it never appears beside a crimson pill view.
 */
export function ScrollProgress() {
  const barRef = useRef<HTMLDivElement | null>(null);
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) setEnabled(true);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const bar = barRef.current;
      if (!bar) return;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const progress = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      bar.style.transform = "scaleX(" + progress + ")";
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [enabled]);

  if (!enabled) return null;
  return (
    <div aria-hidden="true" className="scroll-progress">
      <div ref={barRef} className="scroll-progress__bar" />
    </div>
  );
}

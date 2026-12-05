"use client";

import { useCountUp } from "@/hooks/use-count-up";

export interface CountUpProps {
  /** Final value; rendered as-is on the server and with JS disabled. */
  value: number;
  duration?: number;
}

/** Animated stat number (AD-81): count mode only, tabular numerals. */
export function CountUp({ value, duration }: CountUpProps) {
  const { ref, text } = useCountUp(value, duration);
  return (
    <span ref={ref} className="tabular-nums">
      {text}
    </span>
  );
}

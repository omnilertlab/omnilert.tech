/**
 * Literal colour and font values for Open Graph images.
 *
 * Satori (the renderer behind next/og) only accepts inline styles, so these
 * values cannot come from Tailwind tokens or CSS variables. They are the
 * single sanctioned source of raw colour literals outside the seed module;
 * tools/design-lint.ts exempts this file deliberately (AD-30).
 */
export const OG_THEME = {
  background: "#0b0b0c",
  foreground: "#f4f4f2",
  muted: "#a1a1a0",
  accent: "#d9ff4b",
  fontFamily: "sans-serif",
  size: { width: 1200, height: 630 },
} as const;

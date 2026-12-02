/**
 * Literal colour and font values for Open Graph images.
 *
 * Satori (the renderer behind next/og) only accepts inline styles, so these
 * values cannot come from Tailwind tokens or CSS variables. They are the
 * single sanctioned source of raw colour literals outside the seed module;
 * tools/design-lint.ts exempts this file deliberately (AD-30).
 */
export const OG_THEME = {
  background: "#f7f8fa",
  foreground: "#171a21",
  muted: "#5d6675",
  accent: "#2854d9",
  line: "#d8dee8",
  fontFamily: "sans-serif",
  size: { width: 1200, height: 630 },
} as const;

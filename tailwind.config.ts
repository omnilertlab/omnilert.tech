import type { Config } from "tailwindcss";
import animate from "tailwindcss-animate";

/**
 * ThoughtLab design tokens (AD-80, Refero style 82d52a5f).
 * Void-black canvas, Frost/Ash type, one Crimson Signal for the primary
 * action per view. Every colour, radius, shadow and font size used by
 * product surfaces comes from this token set; tools/design-lint.ts rejects
 * raw values in src/.
 */
const config: Config = {
  darkMode: ["class"],
  content: [
    "./src/app/**/*.{ts,tsx,mdx}",
    "./src/components/**/*.{ts,tsx,mdx}",
    "./src/lib/**/*.{ts,tsx,mdx}",
  ],
  theme: {
    container: {
      center: true,
      padding: "1.5rem",
      screens: { "2xl": "1280px" },
    },
    extend: {
      colors: {
        void: "hsl(var(--void))",
        ash: "hsl(var(--ash))",
        frost: "hsl(var(--frost))",
        graphite: "hsl(var(--graphite))",
        "graphite-text": "hsl(var(--graphite-text))",
        crimson: "hsl(var(--crimson))",
        background: "hsl(var(--background))",
        surface: "hsl(var(--surface))",
        "surface-subtle": "hsl(var(--surface-subtle))",
        foreground: "hsl(var(--foreground))",
        "muted-foreground": "hsl(var(--muted-foreground))",
        border: "hsl(var(--border))",
        "border-strong": "hsl(var(--border-strong))",
        ring: "hsl(var(--ring))",
        accent: "hsl(var(--accent))",
        "accent-ink": "hsl(var(--accent-ink))",
        "status-ok": "hsl(var(--status-ok))",
        "status-warn": "hsl(var(--status-warn))",
        "status-danger": "hsl(var(--status-danger))",
        "status-info": "hsl(var(--status-info))",
        canvas: "hsl(var(--background))",
        ink: "hsl(var(--foreground))",
        muted: "hsl(var(--muted-foreground))",
        line: "hsl(var(--border))",
      },
      borderRadius: {
        sm: "0",
        DEFAULT: "0",
        md: "0",
        lg: "0",
        xl: "0",
        "2xl": "0",
        "3xl": "0",
        full: "9999px",
      },
      fontFamily: {
        sans: ["Space Grotesk Variable", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["JetBrains Mono Variable", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      fontSize: {
        "2xs": ["0.75rem", { lineHeight: "1rem" }],
        xs: ["0.75rem", { lineHeight: "1.25rem" }],
        sm: ["0.875rem", { lineHeight: "1.25rem" }],
        base: ["1rem", { lineHeight: "1.5rem" }],
        lg: ["1.125rem", { lineHeight: "1.875rem" }],
        xl: ["1.25rem", { lineHeight: "1.75rem" }],
        "2xl": ["1.5rem", { lineHeight: "2rem" }],
        "3xl": ["1.875rem", { lineHeight: "2.25rem" }],
        "4xl": ["2.25rem", { lineHeight: "2.5rem" }],
        "5xl": ["3rem", { lineHeight: "1.02", letterSpacing: "-0.035em" }],
        "6xl": ["3.75rem", { lineHeight: "1", letterSpacing: "-0.04em" }],
        display: ["clamp(3rem, 11vw, 12.375rem)", { lineHeight: "0.96", letterSpacing: "-0.009em" }],
        "display-hero": ["clamp(3rem, 6.8vw, 7rem)", { lineHeight: "0.96", letterSpacing: "-0.009em" }],
        "display-sm": ["clamp(2.75rem, 8vw, 5.6875rem)", { lineHeight: "0.92", letterSpacing: "-0.02em" }],
        heading: ["clamp(2.25rem, 6vw, 4.5rem)", { lineHeight: "1.1" }],
        "heading-sm": ["1.6875rem", { lineHeight: "1.2" }],
        subheading: ["1.125rem", { lineHeight: "1.1" }],
        lead: ["1.125rem", { lineHeight: "1.25" }],
        micro: ["0.75rem", { lineHeight: "1rem", letterSpacing: "0.08em" }],
      },
      spacing: {
        gutter: "1.5rem",
        section: "5rem",
        header: "4rem",
        rail: "2.75rem",
        7: "1.75rem",
        9: "2.25rem",
        11: "2.75rem",
        18: "4.5rem",
        22: "5.5rem",
        27: "6.75rem",
        32: "8rem",
        45: "11.25rem",
        50: "12.5rem",
        54: "13.5rem",
      },
      minWidth: {
        graph: "45rem",
        table: "48rem",
      },
      maxWidth: {
        prose: "68ch",
        public: "87.5rem",
      },
      boxShadow: {
        panel: "none",
        overlay: "none",
      },
      transitionDuration: {
        fast: "150ms",
        base: "200ms",
        slow: "250ms",
      },
      transitionTimingFunction: {
        micro: "cubic-bezier(0.33, 1, 0.68, 1)",
        expo: "cubic-bezier(0.16, 1, 0.3, 1)",
      },
      scale: {
        98: "0.98",
        102: "1.02",
      },
    },
  },
  plugins: [animate],
};

export default config;

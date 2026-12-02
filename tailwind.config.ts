import type { Config } from "tailwindcss";
import animate from "tailwindcss-animate";

/**
 * Swiss-grid design tokens (BRIEF.md section 5.2, [DSN-*]).
 * Every colour, radius, shadow and font size used by product surfaces comes
 * from this token set; tools/design-lint.ts rejects raw values in src/.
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
        sm: "0.375rem",
        DEFAULT: "0.375rem",
        md: "0.375rem",
        lg: "0.75rem",
        xl: "0.75rem",
        "2xl": "0.75rem",
        "3xl": "0.75rem",
        full: "9999px",
      },
      fontFamily: {
        sans: ["var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      fontSize: {
        "2xs": ["0.75rem", { lineHeight: "1rem" }],
        xs: ["0.75rem", { lineHeight: "1rem" }],
        sm: ["0.875rem", { lineHeight: "1.25rem" }],
        base: ["1rem", { lineHeight: "1.625rem" }],
        lg: ["1.125rem", { lineHeight: "1.875rem" }],
        xl: ["1.25rem", { lineHeight: "1.75rem" }],
        "2xl": ["1.5rem", { lineHeight: "2rem" }],
        "3xl": ["1.875rem", { lineHeight: "2.25rem" }],
        "4xl": ["2.25rem", { lineHeight: "2.5rem" }],
        "5xl": ["3rem", { lineHeight: "1.02", letterSpacing: "-0.035em" }],
        "6xl": ["3.75rem", { lineHeight: "1", letterSpacing: "-0.04em" }],
        display: ["clamp(2.75rem, 6vw, 5.5rem)", { lineHeight: "0.98", letterSpacing: "-0.04em" }],
        "display-sm": ["clamp(2.25rem, 4.5vw, 4.25rem)", { lineHeight: "1.02", letterSpacing: "-0.035em" }],
        micro: ["0.75rem", { lineHeight: "1rem", letterSpacing: "0.08em" }],
      },
      spacing: {
        gutter: "1.5rem",
        section: "5rem",
        header: "4rem",
        rail: "2.75rem",
      },
      minWidth: {
        graph: "45rem",
        table: "48rem",
      },
      maxWidth: {
        prose: "68ch",
        public: "80rem",
      },
      boxShadow: {
        panel: "0 1px 0 0 hsl(var(--border))",
        overlay: "0 24px 64px -24px hsl(var(--foreground) / 0.28), 0 1px 0 0 hsl(var(--border))",
      },
      transitionDuration: {
        fast: "150ms",
        base: "200ms",
        slow: "250ms",
      },
    },
  },
  plugins: [animate],
};

export default config;

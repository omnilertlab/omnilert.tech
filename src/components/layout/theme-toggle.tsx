// [DSN-9] Theme toggle and dark mode switching
"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  const next = resolvedTheme === "dark" ? "light" : "dark";
  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={() => setTheme(next)}
      aria-label={mounted ? "Switch to " + next + " theme" : "Toggle theme"}
    >
      {mounted ? (resolvedTheme === "dark" ? "Light" : "Dark") : "Theme"}
    </Button>
  );
}

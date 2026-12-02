// [DSN-9] Theme toggle and dark mode switching
"use client";

import { useEffect, useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  const next = resolvedTheme === "dark" ? "light" : "dark";
  const Icon = !mounted || resolvedTheme === "system" ? Monitor : resolvedTheme === "dark" ? Sun : Moon;
  return (
    <Button
      variant="ghost"
      size="sm"
      className="h-11 w-11 px-0 lg:h-9 lg:w-9"
      onClick={() => setTheme(next)}
      aria-label={mounted ? "Switch to " + next + " theme" : "Toggle theme"}
      title={mounted ? "Switch to " + next + " theme" : "Toggle theme"}
    >
      <Icon aria-hidden="true" className="size-4" strokeWidth={1.75} />
    </Button>
  );
}

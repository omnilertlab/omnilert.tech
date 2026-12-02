"use client";

import { useState } from "react";
import { Button } from "./button";

export interface CopyButtonProps {
  value: string;
  label?: string;
  ariaLabel?: string;
  copiedAriaLabel?: string;
  copiedLabel?: string;
  className?: string;
}

export function CopyButton({ value, label = "Copy .md", ariaLabel, copiedAriaLabel, copiedLabel = "Copied", className }: CopyButtonProps) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <Button variant="ghost" size="sm" onClick={copy} className={className} aria-label={copied ? copiedAriaLabel : ariaLabel} aria-live="polite">
      {copied ? copiedLabel : label}
    </Button>
  );
}

import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md";

const VARIANTS: Record<ButtonVariant, string> = {
  // Primary: the one crimson action per view. Hover is motion only —
  // translateY(-1px) + scale(1.02), press scale(0.98); the fill never changes.
  primary: "bg-accent text-accent-ink uppercase tracking-wide transition-transform duration-base ease-micro hover:-translate-y-px hover:scale-102 active:scale-98",
  secondary: "ghost-underline text-foreground",
  ghost: "ghost-underline text-muted-foreground hover:text-foreground",
  danger: "bg-frost text-void hover:opacity-90",
};

const SIZES: Record<ButtonSize, string> = {
  sm: "h-11 px-4 text-xs lg:h-9",
  md: "h-12 px-8 text-sm",
};

// Ghost buttons underline via the scaleX sweep in globals.css; the
// --md/--sm modifier lines the underline up with the button text.
function underlineClass(variant: ButtonVariant, size: ButtonSize): string {
  if (variant !== "secondary" && variant !== "ghost") return "";
  return size === "sm" ? "ghost-underline--sm" : "ghost-underline--md";
}

export function buttonStyles(variant: ButtonVariant = "primary", size: ButtonSize = "md", className?: string): string {
  return cn(
    "inline-flex items-center justify-center gap-2 rounded-full font-medium transition-colors duration-fast ease-out",
    "disabled:pointer-events-none disabled:opacity-50",
    SIZES[size],
    VARIANTS[variant],
    underlineClass(variant, size),
    className,
  );
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export function Button({ variant = "primary", size = "md", className, type = "button", ...props }: ButtonProps) {
  return <button type={type} className={buttonStyles(variant, size, className)} {...props} />;
}

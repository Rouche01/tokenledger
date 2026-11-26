"use client";

import { cn } from "@/lib/cn";

export function Switch({
  checked,
  onCheckedChange,
  disabled,
  className,
  size = "sm",
}: {
  checked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
  size?: "sm" | "default";
}) {
  const dim = size === "sm" ? "h-5 w-9" : "h-6 w-11";
  const thumb = size === "sm" ? "size-4" : "size-5";
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onCheckedChange?.(!checked)}
      className={cn(
        "relative inline-flex shrink-0 items-center rounded-full border border-transparent transition-colors",
        dim,
        checked ? "bg-primary" : "bg-muted",
        disabled && "opacity-40",
        className,
      )}
    >
      <span
        className={cn(
          "pointer-events-none block rounded-full bg-background shadow transition-transform",
          thumb,
          checked ? "translate-x-4" : "translate-x-0.5",
        )}
      />
    </button>
  );
}

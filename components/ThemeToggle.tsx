"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/components/theme-provider";

/* The visible label names the theme the button switches to, so no aria-label is needed:
   the accessible name matches what sighted users read (WCAG 2.5.3). */
export default function ThemeToggle() {
  const { dark, toggleTheme } = useTheme();

  return (
    <button
      type="button"
      onClick={toggleTheme}
      className="ui-focus-ring flex min-h-11 w-full items-center gap-3 rounded-[10px] px-4 text-sm font-medium text-[var(--ui-ink)] transition-colors hover:bg-[var(--ui-surface-muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ui-border-focus)]"
    >
      {dark ? <Sun className="size-5" aria-hidden="true" /> : <Moon className="size-5" aria-hidden="true" />}
      <span>{dark ? "Helles Design" : "Dunkles Design"}</span>
    </button>
  );
}

"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/components/theme-provider";
import { Button } from "@/components/ui/button";

export default function ThemeToggle() {
  const { dark, toggleTheme } = useTheme();
  const label = dark ? "Helles Design" : "Dunkles Design";

  return (
    <Button variant="ghost" iconOnly onClick={toggleTheme} aria-label={label} title={label}>
      {dark ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
    </Button>
  );
}

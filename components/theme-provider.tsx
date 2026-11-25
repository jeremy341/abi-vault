"use client";

import { createContext, useContext, useMemo, useSyncExternalStore, type ReactNode } from "react";

type ThemeContextValue = {
  dark: boolean;
  toggleTheme: () => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

/* The <html> class is the source of truth. The script in app/layout.tsx sets it before
   first paint, so a dark-mode user never sees a light frame. */
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function readDark() {
  return document.documentElement.classList.contains("dark");
}

function toggleTheme() {
  const next = !readDark();
  document.documentElement.classList.toggle("dark", next);
  try {
    window.localStorage.setItem("abi-theme", next ? "dark" : "light");
  } catch {
    // Storage can be blocked; the choice then lasts for this page view.
  }
  listeners.forEach((listener) => listener());
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const dark = useSyncExternalStore(subscribe, readDark, () => false);
  const value = useMemo(() => ({ dark, toggleTheme }), [dark]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error("useTheme must be used inside ThemeProvider");
  return context;
}

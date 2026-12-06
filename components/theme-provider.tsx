"use client";

import { useSyncExternalStore } from "react";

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

function setDark(next: boolean) {
  document.documentElement.classList.toggle("dark", next);
  try {
    window.localStorage.setItem("abi-theme", next ? "dark" : "light");
  } catch {
    // Storage can be blocked; the choice then lasts for this page view.
  }
  listeners.forEach((listener) => listener());
}

function toggleTheme() {
  setDark(!readDark());
}

/* Each caller subscribes for itself. A part that hydrates late, behind Suspense, then first renders
   what the server rendered; a value handed down by a provider would already be the browser's. */
export function useTheme() {
  const dark = useSyncExternalStore(subscribe, readDark, () => false);
  return { dark, setDark, toggleTheme };
}

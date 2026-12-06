"use client";

import { useCallback, useEffect, useState } from "react";

type Request = { href: string; press: readonly string[] };

const GIVE_UP_MS = 12_000;
const LOOK_EVERY_MS = 120;
const MODAL = ".ui-dialog-overlay, .ui-sheet-content";

/**
 * Opens a page's own dialog from quick search: once the page is there and its button is
 * ready, press it. A missing or disabled button (no permission, nothing to count, still
 * loading) is left alone, and the person simply stands on the right page.
 */
export function usePagePress(pathname: string) {
  const [request, setRequest] = useState<Request | null>(null);

  useEffect(() => {
    if (!request) return;
    const timeout = window.setTimeout(() => setRequest(null), GIVE_UP_MS);
    return () => window.clearTimeout(timeout);
  }, [request]);

  useEffect(() => {
    if (!request || pathname !== request.href) return;
    const timer = window.setInterval(() => {
      if (document.querySelector(MODAL)) return;
      const buttons = document.querySelectorAll<HTMLButtonElement>("#dashboard-content button");
      const button = [...buttons].find((candidate) => !candidate.disabled && request.press.includes(candidate.textContent?.trim() ?? ""));
      if (!button) return;
      window.clearInterval(timer);
      /* Focus first, so closing the dialog returns to a real control. */
      button.focus({ preventScroll: true });
      button.click();
      setRequest(null);
    }, LOOK_EVERY_MS);
    return () => window.clearInterval(timer);
  }, [request, pathname]);

  return useCallback((next: Request) => setRequest(next), []);
}

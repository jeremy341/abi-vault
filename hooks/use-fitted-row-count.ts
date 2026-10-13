"use client";

import { useEffect, useState, type RefObject } from "react";

/* Where the table body is a fixed-height region that clips, rather than a page that scrolls. */
const FITTED_QUERY = "(min-width: 1100px), (orientation: landscape)";
const MIN_ROWS = 1;

/**
 * How many rows fit the table body without being cut off. The body keeps a fixed height, so
 * the count is its height divided by the least height a row needs (`minRowRem`). Re-measures
 * when the body resizes and when `key` (presentation mode) changes. Where the page scrolls
 * instead (tablet portrait) or before anything is measured, it reports `fallback`, unfitted.
 */
export function useFittedRowCount(
  ref: RefObject<HTMLElement | null>,
  fallback: number,
  key: string,
  minRowRem: number,
) {
  const [fitted, setFitted] = useState<number | null>(null);

  useEffect(() => {
    const body = ref.current;
    if (!body) return;
    const media = window.matchMedia(FITTED_QUERY);

    const update = () => {
      const remPx = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      const height = body.clientHeight;
      if (!media.matches || !height) {
        setFitted(null);
        return;
      }
      setFitted(Math.max(MIN_ROWS, Math.floor(height / (minRowRem * remPx))));
    };

    update();
    const resizes = new ResizeObserver(update);
    resizes.observe(body);
    media.addEventListener("change", update);
    return () => {
      resizes.disconnect();
      media.removeEventListener("change", update);
    };
  }, [ref, key, minRowRem]);

  return { rows: fitted ?? fallback, fitted: fitted !== null };
}

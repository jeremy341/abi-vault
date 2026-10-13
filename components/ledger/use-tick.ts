"use client";

import { useLayoutEffect, useRef } from "react";
import {
  interpolateMinor,
  splitAmount,
  type MinorInput,
  type SignMode,
} from "@/lib/ledger/format";

const DURATION_MS = 420;

function toBigInt(value: MinorInput) {
  if (typeof value === "bigint") return value;
  if (typeof value === "number") return BigInt(Math.round(value));
  return BigInt(value);
}

/**
 * Counts a figure from its shown value to a new one. Returns the three refs the Figure
 * attaches to its sign, whole and cents nodes; frames write straight to those nodes so no
 * React render runs per frame. Skipped on first paint, for unchanged values, and when the
 * user prefers reduced motion.
 */
export function useTick(enabled: boolean, minor: MinorInput, sign: SignMode) {
  const signRef = useRef<HTMLSpanElement>(null);
  const wholeRef = useRef<HTMLSpanElement>(null);
  const fractionRef = useRef<HTMLSpanElement>(null);
  const shown = useRef<bigint | null>(null);

  useLayoutEffect(() => {
    const target = toBigInt(minor);
    const from = shown.current;

    const write = (value: bigint) => {
      shown.current = value;
      const next = splitAmount(value, { sign });
      if (signRef.current) signRef.current.textContent = next.sign;
      if (wholeRef.current) wholeRef.current.textContent = next.whole;
      if (fractionRef.current) fractionRef.current.textContent = `,${next.fraction}`;
    };

    if (
      !enabled ||
      from === null ||
      from === target ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      shown.current = target;
      return;
    }

    const start = performance.now();
    let frameId = 0;

    const frame = (now: number) => {
      const progress = Math.min(1, (now - start) / DURATION_MS);
      const eased = 1 - Math.pow(1 - progress, 4);
      write(interpolateMinor(from, target, eased));
      if (progress < 1) frameId = window.requestAnimationFrame(frame);
    };

    write(from);
    frameId = window.requestAnimationFrame(frame);

    return () => window.cancelAnimationFrame(frameId);
  }, [enabled, minor, sign]);

  return { signRef, wholeRef, fractionRef };
}

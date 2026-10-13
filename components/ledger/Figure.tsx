"use client";

import { cn } from "@/lib/utils";
import {
  formatEuro,
  splitAmount,
  type MinorInput,
  type SignMode,
} from "@/lib/ledger/format";
import { useTick } from "./use-tick";
import styles from "./ledger.module.css";

export type FigureProps = {
  /** Amount in minor units (cents). */
  minor: MinorInput;
  size?: "sm" | "base" | "lg" | "display";
  sign?: SignMode;
  symbol?: boolean;
  /** Count from the previous value when it changes after first paint. */
  tick?: boolean;
  className?: string;
};

export function Figure({
  minor,
  size = "base",
  sign = "negative",
  symbol = true,
  tick = false,
  className,
}: FigureProps) {
  const { signRef, wholeRef, fractionRef } = useTick(tick, minor, sign);
  const amount = splitAmount(minor, { sign });

  return (
    <span className={cn(styles.figure, className)} data-size={size}>
      <span className={styles.srOnly}>{formatEuro(minor, { sign, symbol })}</span>
      <span aria-hidden="true" ref={signRef}>{amount.sign}</span>
      <span aria-hidden="true" ref={wholeRef}>{amount.whole}</span>
      <span aria-hidden="true" className={styles.fraction} ref={fractionRef}>,{amount.fraction}</span>
      {symbol ? <span aria-hidden="true" className={styles.symbol}>€</span> : null}
    </span>
  );
}

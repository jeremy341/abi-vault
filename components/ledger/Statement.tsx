import { Figure } from "./Figure";
import type { MinorInput, SignMode } from "@/lib/ledger/format";
import styles from "./ledger.module.css";

export type StatementLine = {
  label: string;
  minor: MinorInput;
  sign?: SignMode;
};

/**
 * The cash-book calculation: Einnahmen, Ausgaben, then the result under a double rule.
 * Reads as arithmetic, not as a row of stat cards.
 */
export function Statement({
  lines,
  result,
  resultSize = "display",
  tick = false,
}: {
  lines: StatementLine[];
  result: { label: string; minor: MinorInput };
  resultSize?: "lg" | "display";
  tick?: boolean;
}) {
  return (
    <dl className={styles.statement}>
      {lines.map((line) => (
        <div className={styles.statementLine} key={line.label}>
          <dt className={styles.statementLabel}>{line.label}</dt>
          <span className={styles.leader} aria-hidden="true" />
          <dd>
            <Figure minor={line.minor} sign={line.sign ?? "negative"} tick={tick} />
          </dd>
        </div>
      ))}
      <div className={styles.statementResult}>
        <dt className={styles.statementResultLabel}>{result.label}</dt>
        <dd>
          <Figure minor={result.minor} size={resultSize} tick={tick} />
        </dd>
      </div>
    </dl>
  );
}

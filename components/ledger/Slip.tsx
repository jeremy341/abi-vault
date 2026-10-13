import { Children, type CSSProperties, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import styles from "./ledger.module.css";

/**
 * Beleg-Streifen: the receipt strip. Torn bottom edge, mono type, dotted leaders.
 * With `print`, each line is revealed in turn like a thermal printer feeding out.
 */
export function Slip({
  title,
  children,
  print = false,
  className,
}: {
  title: string;
  children: ReactNode;
  print?: boolean;
  className?: string;
}) {
  return (
    <div className={cn(styles.slipWrap, className)} data-print={print ? "true" : undefined}>
      <div className={styles.slip}>
        <h3 className={cn(styles.slipTitle, styles.printLine)} style={{ "--i": 0 } as CSSProperties}>{title}</h3>
        {Children.toArray(children).map((child, index) => (
          <div className={styles.printLine} style={{ "--i": index + 1 } as CSSProperties} key={index}>
            {child}
          </div>
        ))}
      </div>
    </div>
  );
}

export function SlipLine({ label, value }: { label: ReactNode; value: ReactNode }) {
  return (
    <div className={styles.slipLine}>
      <span>{label}</span>
      <span className={styles.leader} aria-hidden="true" />
      <span>{value}</span>
    </div>
  );
}

export function SlipTear() {
  return <hr className={styles.slipTear} />;
}

export function SlipTotal({ label, value }: { label: ReactNode; value: ReactNode }) {
  return (
    <div className={styles.slipTotal}>
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}

import { Skeleton } from "@/components/ui/skeleton";
import styles from "./ledger.module.css";

/* Fixed width cycles: deterministic so server and client render the same markup. */
const TITLE_WIDTHS = [62, 48, 71, 55, 66, 44, 58, 69, 51, 64];
const META_WIDTHS = [34, 28, 40, 31, 36, 26, 38, 30, 33, 29];

/** Ledger rows with the exact geometry of LedgerRow, so nothing shifts when data arrives. */
export function LedgerRowsSkeleton({
  rows = 8,
  lead = true,
  value = true,
  label = "Einträge werden geladen",
}: {
  rows?: number;
  lead?: boolean;
  value?: boolean;
  label?: string;
}) {
  return (
    <div aria-busy="true">
      <span className={styles.srOnly} role="status">{label}</span>
      <div aria-hidden="true">
        {Array.from({ length: rows }, (_, index) => (
          <div className={styles.skeletonRow} key={index}>
            {lead ? <Skeleton className={styles.bar} style={{ width: "2.5rem" }} /> : null}
            <div className={styles.skeletonBody}>
              <Skeleton className={styles.barTall} style={{ width: `${TITLE_WIDTHS[index % TITLE_WIDTHS.length]}%` }} />
              <Skeleton className={styles.bar} style={{ width: `${META_WIDTHS[index % META_WIDTHS.length]}%` }} />
            </div>
            {value ? <Skeleton className={styles.barTall} style={{ width: "4.5rem" }} /> : null}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Stands in for a Statement: two quiet lines and a large result. */
export function StatementSkeleton({ label = "Kassenstand wird geladen" }: { label?: string }) {
  return (
    <div aria-busy="true" style={{ display: "grid", gap: "var(--space-3)" }}>
      <span className={styles.srOnly} role="status">{label}</span>
      <div aria-hidden="true" style={{ display: "grid", gap: "var(--space-3)" }}>
        <Skeleton className={styles.bar} style={{ width: "100%" }} />
        <Skeleton className={styles.bar} style={{ width: "100%" }} />
        <Skeleton style={{ width: "62%", height: "var(--text-display)", marginTop: "var(--space-3)" }} />
      </div>
    </div>
  );
}

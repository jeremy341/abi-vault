import styles from "./ledger.module.css";

/** Place inside a `position: relative` container. Shown while cached data is being refreshed. */
export function RefreshLine({ active, label = "Wird aktualisiert" }: { active: boolean; label?: string }) {
  if (!active) return null;
  return <div className={styles.refreshLine} role="progressbar" aria-label={label} aria-busy="true" />;
}

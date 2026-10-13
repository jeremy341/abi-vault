import styles from "./ledger.module.css";

export function ProgressRule({ percent, label }: { percent: number; label: string }) {
  const clamped = Math.min(100, Math.max(0, percent));
  return (
    <div
      className={styles.progress}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={clamped}
    >
      <span className={styles.progressFill} style={{ transform: `scaleX(${clamped / 100})` }} />
    </div>
  );
}

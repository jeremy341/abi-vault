import styles from "./ledger.module.css";

export function InlineError({
  message,
  onRetry,
  retryLabel = "Erneut laden",
}: {
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
}) {
  return (
    <div className={styles.inlineError} role="alert">
      <span>{message}</span>
      {onRetry ? (
        <button type="button" onClick={onRetry}>{retryLabel}</button>
      ) : null}
    </div>
  );
}

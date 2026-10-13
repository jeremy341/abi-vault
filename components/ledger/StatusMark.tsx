import { cn } from "@/lib/utils";
import styles from "./ledger.module.css";

export type StatusKind = "open" | "done" | "pending" | "rejected";

/** A drawn glyph plus a label. State is never carried by colour alone. */
export function StatusMark({
  kind,
  label,
  tone,
  className,
}: {
  kind: StatusKind;
  label: string;
  tone?: "alert";
  className?: string;
}) {
  return (
    <span className={cn(styles.mark, className)} data-tone={tone}>
      <svg viewBox="0 0 14 14" fill="none" aria-hidden="true">
        {kind === "open" ? (
          <circle cx="7" cy="7" r="5.5" stroke="currentColor" strokeWidth="1.5" />
        ) : null}
        {kind === "done" ? (
          <>
            <circle cx="7" cy="7" r="6.25" fill="currentColor" />
            <path d="M4.3 7.2 6.2 9l3.5-3.7" stroke="var(--paper)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </>
        ) : null}
        {kind === "pending" ? (
          <>
            <circle cx="7" cy="7" r="5.5" stroke="currentColor" strokeWidth="1.5" />
            <path d="M7 3a4 4 0 0 0 0 8z" fill="currentColor" />
          </>
        ) : null}
        {kind === "rejected" ? (
          <>
            <circle cx="7" cy="7" r="5.5" stroke="currentColor" strokeWidth="1.5" />
            <path d="M3.4 10.6 10.6 3.4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </>
        ) : null}
      </svg>
      <span>{label}</span>
    </span>
  );
}

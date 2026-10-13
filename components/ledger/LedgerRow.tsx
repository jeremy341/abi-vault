import type { ReactNode } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { Figure } from "./Figure";
import type { MinorInput } from "@/lib/ledger/format";
import styles from "./ledger.module.css";

export function LedgerList({
  children,
  label,
  className,
}: {
  children: ReactNode;
  label?: string;
  className?: string;
}) {
  return (
    <ul className={cn(styles.list, className)} aria-label={label}>
      {children}
    </ul>
  );
}

type RowBase = {
  /** Date or short leading cell. */
  lead?: ReactNode;
  title: ReactNode;
  meta?: ReactNode;
  status?: ReactNode;
  value?: ReactNode;
  className?: string;
};

export type LedgerRowProps = RowBase &
  (
    | { href: string; onClick?: never }
    | { onClick: () => void; href?: never }
    | { href?: undefined; onClick?: undefined }
  );

/** One ledger entry. Renders a list item; becomes a link or button when interactive. */
export function LedgerRow({
  lead,
  title,
  meta,
  status,
  value,
  href,
  onClick,
  className,
}: LedgerRowProps) {
  const content = (
    <>
      {lead ? <span className={styles.lead}>{lead}</span> : null}
      <span className={styles.body}>
        <span className={styles.title}>{title}</span>
        {meta ? <span className={styles.meta}>{meta}</span> : null}
      </span>
      {status ? <span className={styles.status}>{status}</span> : null}
      {value ? <span className={styles.value}>{value}</span> : null}
    </>
  );

  const rowClass = cn(styles.row, (href || onClick) && styles.rowInteractive, className);

  return (
    <li>
      {href ? (
        <Link href={href} className={rowClass}>{content}</Link>
      ) : onClick ? (
        <button type="button" className={rowClass} onClick={onClick}>{content}</button>
      ) : (
        <div className={rowClass}>{content}</div>
      )}
    </li>
  );
}

/** A calendar-day group: sticky label, optional quiet subtotal, then its rows. */
export function LedgerGroup({
  label,
  subtotalMinor,
  children,
}: {
  label: string;
  subtotalMinor?: MinorInput;
  children: ReactNode;
}) {
  return (
    <section>
      <header className={styles.groupHead}>
        <h3>{label}</h3>
        {subtotalMinor !== undefined ? <Figure minor={subtotalMinor} size="sm" sign="negative" /> : null}
      </header>
      {children}
    </section>
  );
}

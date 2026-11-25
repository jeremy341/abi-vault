import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, FileText } from "lucide-react";
import styles from "@/app/dashboard/dashboard.module.css";

/*
 * Shared building blocks for the Finanzübersicht. Every presentation mode
 * (desktop, tablet, phone) composes these; only the layout wrappers differ.
 * Money arrives as preformatted German strings, so this file only decides
 * sign-based tone (with the sign itself always visible) and progress rendering.
 */

export type DashboardTransactionView = {
  title: string;
  category: string;
  date: string;
  amount: string;
};

export type DashboardGoalView = {
  title: string;
  target: string;
  saved: string;
  progress: number;
  date: string;
};

export type DashboardCategoryView = {
  title: string;
  amount: string;
  progress: number;
};

export type DashboardReviewView = {
  title: string;
  detail: string;
  href: string;
};

function clampPercent(value: number) {
  return Math.min(100, Math.max(0, Math.round(value)));
}

export function ProgressBar({ value, label }: { value: number; label: string }) {
  const percent = clampPercent(value);
  return (
    <div
      className={styles.progressTrack}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
    >
      <span className={styles.progressFill} style={{ transform: `scaleX(${percent / 100})` }} />
    </div>
  );
}

export function DashboardError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className={styles.errorBanner} role="alert">
      <span>{message}</span>
      <button type="button" className={styles.retryButton} onClick={onRetry}>
        Erneut laden
      </button>
    </div>
  );
}

export function MetricCell({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className={styles.metric}>
      <span className={styles.metricLabel}>{label}</span>
      <strong className={styles.metricValue}>{value}</strong>
      {hint ? <small className={styles.metricHint}>{hint}</small> : null}
    </div>
  );
}

export function PanelHeader({
  title,
  description,
  action,
  value,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  value?: ReactNode;
}) {
  const aside = value ?? action;
  return (
    <header className={styles.panelHeader}>
      <div className={styles.panelHeading}>
        <h2>{title}</h2>
        {description ? <p>{description}</p> : null}
      </div>
      {aside ? <div className={styles.panelAside}>{aside}</div> : null}
    </header>
  );
}

export function TransactionRow({
  item,
  variant,
}: {
  item: DashboardTransactionView;
  variant: "table" | "compact";
}) {
  const positive = item.amount.startsWith("+");
  const amountClass = `${styles.amount} ${positive ? styles.amountPositive : styles.amountNegative}`;

  if (variant === "compact") {
    return (
      <div className={styles.txCompact}>
        <span className={styles.txText}>
          <strong>{item.title}</strong>
          <small>
            {item.category}, {item.date}
          </small>
        </span>
        <b className={amountClass}>{item.amount}</b>
      </div>
    );
  }

  return (
    <div className={styles.txRow}>
      <span className={styles.txText}>
        <strong>{item.title}</strong>
      </span>
      <span className={styles.txMeta}>{item.category}</span>
      <span className={styles.txMeta}>{item.date}</span>
      <b className={amountClass}>{item.amount}</b>
    </div>
  );
}

export function GoalRow({ goal }: { goal: DashboardGoalView }) {
  return (
    <div className={styles.goalRow}>
      <span className={styles.txText}>
        <strong>{goal.title}</strong>
        <small>{goal.saved}</small>
      </span>
      <ProgressBar value={goal.progress} label={`Fortschritt ${goal.title}`} />
      <b className={styles.percent}>{clampPercent(goal.progress)}&nbsp;%</b>
    </div>
  );
}

export function GoalCard({ goal }: { goal: DashboardGoalView }) {
  return (
    <article className={styles.goalCard}>
      <header className={styles.goalCardHeader}>
        <strong>{goal.title}</strong>
        <span className={styles.percent}>{clampPercent(goal.progress)}&nbsp;%</span>
      </header>
      <strong className={styles.goalTarget}>{goal.target}</strong>
      <p className={styles.txMeta}>{goal.saved}</p>
      <ProgressBar value={goal.progress} label={`Fortschritt ${goal.title}`} />
      <p className={styles.txMeta}>Ziel: {goal.date}</p>
    </article>
  );
}

export function CategoryRow({ item }: { item: DashboardCategoryView }) {
  return (
    <div className={styles.categoryRow}>
      <span className={styles.txText}>
        <strong>{item.title}</strong>
        <small>{item.amount}</small>
      </span>
      <ProgressBar value={item.progress} label={`Anteil ${item.title}`} />
      <b className={styles.percent}>{clampPercent(item.progress)}&nbsp;%</b>
    </div>
  );
}

export function ReviewRow({ item }: { item: DashboardReviewView }) {
  return (
    <Link href={item.href} className={styles.reviewRow}>
      <FileText aria-hidden="true" />
      <span className={styles.txText}>
        <strong>{item.title}</strong>
        <small>{item.detail}</small>
      </span>
      <ArrowRight aria-hidden="true" />
    </Link>
  );
}

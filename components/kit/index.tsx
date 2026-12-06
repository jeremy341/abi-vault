/*
 * The Abi Vault component kit. Screens are composed from these and nothing else:
 * Page (with the section tabs), Hero, Card, Section, List/Row, DateMark, Bars, GoalLine, Metrics, Tabs, Status/Badge, Meter, Field.
 * Styles live in app/styles/kit.css.
 */
import Link from "next/link";
import { X } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { useId } from "react";
import { SelectFieldLabelProvider } from "./select";
import { Button, buttonClass, type ButtonSize, type ButtonVariant } from "@/components/ui/button";
import { DialogCloseButton } from "@/components/ui/dialog";
import { SectionTabs } from "@/components/presentation/SectionTabs";
import { cn } from "@/lib/utils";

export { Button };
export { DateField } from "./date-field";
export { FormError } from "./form-error";
export { Select, SearchSelect, type Option } from "./select";
export { Stepper } from "./stepper";
export { EmptyState } from "@/components/ui/empty-state";

export type Tone = "neutral" | "success" | "warning" | "danger";

/* Page ------------------------------------------------------------------ */

export function Page({
  title,
  eyebrow,
  description,
  actions,
  width,
  children,
  className,
  ...props
}: Omit<ComponentProps<"section">, "title"> & {
  title: ReactNode;
  /** Short real context above the title: workspace, period, date. */
  eyebrow?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  width?: "narrow";
  children?: ReactNode;
}) {
  return (
    <section className={cn("ui-page", className)} data-width={width} {...props}>
      <header className="ui-page-head">
        <div className="ui-page-heading">
          {eyebrow ? <p className="ui-page-eyebrow">{eyebrow}</p> : null}
          <h1 className="ui-page-title">{title}</h1>
          {description ? <div className="ui-page-desc">{description}</div> : null}
        </div>
        {actions ? <div className="ui-page-actions">{actions}</div> : null}
      </header>
      {/* The other routes of this section; nothing outside the dashboard shell. */}
      <SectionTabs />
      {children}
    </section>
  );
}

/* Card ------------------------------------------------------------------ */

export function Card({
  title,
  count,
  description,
  actions,
  footer,
  flush = false,
  clip = false,
  children,
  className,
  ...props
}: Omit<ComponentProps<"section">, "title"> & {
  title?: ReactNode;
  count?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  footer?: ReactNode;
  /** Body runs to the card edges: lists and tables. */
  flush?: boolean;
  clip?: boolean;
}) {
  const hasBody = children !== undefined && children !== null && children !== false;
  return (
    <section className={cn("ui-card", className)} data-clip={clip || undefined} {...props}>
      {title || actions ? (
        <header className="ui-card-head">
          <div className="ui-card-heading">
            {title ? (
              <h2 className="ui-card-title">
                {title}
                {count !== undefined ? <span className="ui-card-count">{count}</span> : null}
              </h2>
            ) : null}
            {description ? <div className="ui-card-desc">{description}</div> : null}
          </div>
          {actions ? <div className="ui-card-actions">{actions}</div> : null}
        </header>
      ) : null}
      {hasBody ? (
        <div className="ui-card-body" data-flush={flush || undefined}>
          {children}
        </div>
      ) : null}
      {footer ? <footer className="ui-card-foot">{footer}</footer> : null}
    </section>
  );
}

export function Section({ title, count, actions, children, className }: { title: ReactNode; count?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("ui-section", className)}>
      <div className="ui-section-head">
        <h2 className="ui-section-title">
          {title}
          {count !== undefined ? <span className="ui-card-count">{count}</span> : null}
        </h2>
        {actions}
      </div>
      {children}
    </section>
  );
}

/* Hero ------------------------------------------------------------------ */

export type HeroFact = {
  label: string;
  value: ReactNode;
  detail?: ReactNode;
  href?: string;
  tone?: Tone;
};

/** The one inverted block on a screen: the number that matters, and a few facts nothing else on the page says. */
export function Hero({ label, value, facts, children, ...props }: Omit<ComponentProps<"div">, "children"> & { label: ReactNode; value: ReactNode; facts?: ReadonlyArray<HeroFact>; children?: ReactNode }) {
  return (
    <div className="ui-hero" data-single={facts?.length ? undefined : true} {...props}>
      <div className="ui-hero-main">
        <div className="ui-hero-label">{label}</div>
        <div className="ui-hero-value">{value}</div>
        {children}
      </div>
      {facts?.length ? (
        <div className="ui-hero-facts">
          {facts.map((fact) => {
            const inner = (
              <>
                <span className="ui-hero-fact-label">{fact.label}</span>
                <span className="ui-hero-fact-value" data-tone={fact.tone}>{fact.value}</span>
                {fact.detail ? <span className="ui-hero-fact-sub">{fact.detail}</span> : null}
              </>
            );
            return fact.href ? (
              <Link key={fact.label} href={fact.href} className="ui-hero-fact">{inner}</Link>
            ) : (
              <div key={fact.label} className="ui-hero-fact">{inner}</div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

/** How one total splits into two parts, with a worded legend. */
export function Ratio({ a, b }: { a: { label: string; amount: number; text: string }; b: { label: string; amount: number; text: string } }) {
  const empty = a.amount + b.amount <= 0;
  return (
    <>
      <div className="ui-ratio" data-empty={empty || undefined} aria-hidden="true">
        <span style={{ flexGrow: empty ? 1 : a.amount, flexBasis: 0, display: !empty && a.amount === 0 ? "none" : undefined }} />
        {!empty && b.amount > 0 ? <span data-part="b" style={{ flexGrow: b.amount, flexBasis: 0 }} /> : null}
      </div>
      <div className="ui-legend">
        <span>{a.label} <b>{a.text}</b></span>
        <span data-part="b">{b.label} <b>{b.text}</b></span>
      </div>
    </>
  );
}

export function Bars({ items, label }: { label: string; items: ReadonlyArray<{ name: string; detail?: string; share: number; value: ReactNode; tone?: Tone }> }) {
  return (
    <ul className="ui-bars" aria-label={label}>
      {items.map((item) => (
        <li key={item.name}>
          <span className="ui-bars-name">
            <b title={item.name}>{item.name}</b>
            {item.detail ? <span>{item.detail}</span> : null}
          </span>
          <Meter value={item.share} tone={item.tone} label={`${item.name}: ${Math.round(item.share)} Prozent`} />
          <span className="ui-bars-value">{item.value}</span>
        </li>
      ))}
    </ul>
  );
}

/* Lists ----------------------------------------------------------------- */

export function List({ children, className, ...props }: ComponentProps<"div">) {
  return (
    <div className={cn("ui-list", className)} {...props}>
      {children}
    </div>
  );
}

type RowProps = {
  leading?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  trailing?: ReactNode;
  actions?: ReactNode;
  href?: string;
  onClick?: () => void;
  selected?: boolean;
  className?: string;
  "aria-label"?: string;
};

/* With actions, the main area becomes its own button so nothing nests inside a button. */
export function Row({ leading, title, subtitle, trailing, actions, href, onClick, selected, className, ...aria }: RowProps) {
  const inner = (
    <>
      {leading ? <span className="ui-row-lead">{leading}</span> : null}
      <span className="ui-row-text">
        <span className="ui-row-title" title={typeof title === "string" ? title : undefined}>{title}</span>
        {subtitle ? <span className="ui-row-sub">{subtitle}</span> : null}
      </span>
      {trailing ? <span className="ui-row-trail">{trailing}</span> : null}
      {actions ? <span className="ui-row-actions">{actions}</span> : null}
    </>
  );
  const shared = { className: cn("ui-row", className), "data-selected": selected || undefined, ...aria };
  if (href) return <Link href={href} {...shared}>{inner}</Link>;
  if (onClick && actions) {
    return (
      <div {...shared} data-hit="true">
        <button type="button" className="ui-row-hit" onClick={onClick}>
          {leading ? <span className="ui-row-lead">{leading}</span> : null}
          <span className="ui-row-text">
            <span className="ui-row-title">{title}</span>
            {subtitle ? <span className="ui-row-sub">{subtitle}</span> : null}
          </span>
          {trailing ? <span className="ui-row-trail">{trailing}</span> : null}
        </button>
        <span className="ui-row-actions">{actions}</span>
      </div>
    );
  }
  if (onClick) {
    return (
      <button type="button" onClick={onClick} aria-pressed={selected} {...shared}>
        {inner}
      </button>
    );
  }
  return <div {...shared}>{inner}</div>;
}

export function Tile({ tone, children, className }: { tone?: Tone | "solid"; children: ReactNode; className?: string }) {
  return (
    <span className={cn("ui-tile", className)} data-tone={tone} aria-hidden="true">
      {children}
    </span>
  );
}

/** A row's date as its leading mark: day over month, with the full date for screen readers. */
export function DateMark({ date }: { date: Date }) {
  if (Number.isNaN(date.getTime())) return <span className="ui-date" aria-hidden="true">–</span>;
  const year = date.getFullYear();
  const month = date.toLocaleDateString("de-DE", { month: "short" }).replace(".", "");
  const iso = `${year}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  return (
    <time className="ui-date" dateTime={iso}>
      <span className="sr-only">{date.toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" })}, </span>
      <b aria-hidden="true">{date.getDate()}</b>
      <span aria-hidden="true">{year === new Date().getFullYear() ? month : `${month} ${String(year).slice(2)}`}</span>
    </time>
  );
}

/* Numbers --------------------------------------------------------------- */

/** Side-by-side figures set straight on the page, without a box each. */
export function Metrics({ children, className, ...props }: ComponentProps<"div">) {
  return (
    <div className={cn("ui-metrics", className)} {...props}>
      {children}
    </div>
  );
}

export function Metric({ label, value, detail, tone }: { label: ReactNode; value: ReactNode; detail?: ReactNode; tone?: Tone }) {
  return (
    <div className="ui-metric" data-tone={tone}>
      <span className="ui-metric-label">{label}</span>
      <span className="ui-metric-value">{value}</span>
      {detail ? <span className="ui-metric-detail">{detail}</span> : null}
    </div>
  );
}

export function Meter({ value, tone, label }: { value: number; tone?: Tone; label: string }) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div className="ui-meter" data-tone={tone} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={clamped}>
      <span style={{ width: `${clamped}%` }} />
    </div>
  );
}

/** One goal: name and percent, meter, one line of detail. */
export function GoalLine({ title, progress, detail, tone }: { title: string; progress: number; detail: ReactNode; tone?: Tone }) {
  return (
    <span className="ui-goal-line">
      <span><b>{title}</b><span>{progress} %</span></span>
      <Meter value={progress} tone={tone} label={`${title}: ${progress} Prozent`} />
      <small>{detail}</small>
    </span>
  );
}

export function Facts({ items, stacked }: { items: ReadonlyArray<{ label: ReactNode; value: ReactNode }>; /** For values that are sentences. */ stacked?: boolean }) {
  return (
    <dl className="ui-facts" data-stacked={stacked || undefined}>
      {items.map((item, index) => (
        <div key={index}>
          <dt>{item.label}</dt>
          <dd>{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/* Status ---------------------------------------------------------------- */

/** Status is never colour alone: the children are the word. */
export function Status({ tone, children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className="ui-status" data-tone={tone}>
      {children}
    </span>
  );
}

export function Badge({ tone, children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className="ui-badge" data-tone={tone}>
      {children}
    </span>
  );
}

export function Alert({ tone, icon, action, children, ...props }: ComponentProps<"div"> & { tone?: Tone; icon?: ReactNode; action?: ReactNode }) {
  return (
    <div className="ui-alert" data-tone={tone} role={tone === "danger" ? "alert" : "status"} {...props}>
      {icon}
      <span className="ui-alert-text">{children}</span>
      {action}
    </div>
  );
}

/* Tabs ------------------------------------------------------------------ */

export function Tabs<T extends string>({
  label,
  items,
  value,
  onChange,
}: {
  label: string;
  items: ReadonlyArray<{ value: T; label: ReactNode; count?: number }>;
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="ui-tabs" role="group" aria-label={label}>
      {items.map((item) => (
        <button
          key={item.value}
          type="button"
          className="ui-tab"
          data-active={item.value === value || undefined}
          aria-pressed={item.value === value}
          onClick={() => onChange(item.value)}
        >
          {item.label}
          {item.count !== undefined ? <span className="ui-tab-count">{item.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

/* Forms ----------------------------------------------------------------- */

export function Field({
  label,
  hint,
  error,
  span,
  children,
  className,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  span?: 2;
  children: ReactNode;
  className?: string;
}) {
  const labelId = useId();
  return (
    <label className={cn("ui-field", className)} data-span={span}>
      <span className="ui-label" id={labelId}>{label}</span>
      <SelectFieldLabelProvider id={labelId}>{children}</SelectFieldLabelProvider>
      {error ? <span className="ui-error-text" role="alert">{error}</span> : hint ? <span className="ui-hint">{hint}</span> : null}
    </label>
  );
}

/* Loading --------------------------------------------------------------- */

export function SkeletonRows({ rows = 3, label = "Wird geladen…" }: { rows?: number; label?: string }) {
  return (
    <div className="ui-skeleton-rows" role="status" aria-label={label}>
      {Array.from({ length: rows }, (_, index) => (
        <div className="ui-skeleton-row" key={index} data-skeleton-variant={index % 3} aria-hidden="true">
          <span className="ui-skeleton ui-skeleton-avatar" />
          <span className="ui-skeleton-copy">
            <span className="ui-skeleton ui-skeleton-line-primary" />
            <span className="ui-skeleton ui-skeleton-line-secondary" />
          </span>
          <span className="ui-skeleton ui-skeleton-end" />
        </div>
      ))}
    </div>
  );
}

/* Links that look like buttons ------------------------------------------ */

export function ButtonLink({
  variant = "secondary",
  size = "md",
  className,
  ...props
}: ComponentProps<typeof Link> & { variant?: ButtonVariant; size?: ButtonSize }) {
  return <Link {...props} {...buttonClass(variant, size, className)} />;
}

/* Dialog chrome ---------------------------------------------------------- */

export function ModalHeader({ title, description, closeLabel = "Dialog schließen", closeDisabled }: { title: ReactNode; description?: ReactNode; closeLabel?: string; closeDisabled?: boolean }) {
  return (
    <header className="ui-modal-head">
      <div className="ui-modal-head-copy">
        <h2 className="ui-modal-title">{title}</h2>
        {description ? <p className="ui-modal-desc">{description}</p> : null}
      </div>
      <DialogCloseButton className="ui-btn" data-variant="ghost" data-size="sm" data-icon="true" aria-label={closeLabel} disabled={closeDisabled}>
        <X aria-hidden="true" />
      </DialogCloseButton>
    </header>
  );
}

export function ModalBody({ children, className, ...props }: ComponentProps<"div">) {
  return (
    <div className={cn("ui-modal-body", className)} {...props}>
      {children}
    </div>
  );
}

export function ModalFooter({ children, className, ...props }: ComponentProps<"footer">) {
  return (
    <footer className={cn("ui-modal-foot", className)} {...props}>
      {children}
    </footer>
  );
}

/** Cancel for a dialog footer: plays the exit motion, then closes. */
export function ModalCancel({ children = "Abbrechen", disabled }: { children?: ReactNode; disabled?: boolean }) {
  return (
    <DialogCloseButton className="ui-btn" data-variant="ghost" disabled={disabled}>
      {children}
    </DialogCloseButton>
  );
}

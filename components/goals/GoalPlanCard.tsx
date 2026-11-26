import type { CSSProperties } from "react";
import type { GoalPlan } from "@/lib/finance/goal-plan";
import { formatEuro } from "@/lib/ledger/format";

/* Beyond this many months single blocks get too thin to read. */
const MAX_BLOCKS = 24;

function timeLeft(days: number, months: number | null) {
  if (days < 0) return `${-days} ${days === -1 ? "Tag" : "Tage"} drüber`;
  if (days === 0) return "Heute";
  if (days < 60) return `${days} ${days === 1 ? "Tag" : "Tage"}`;
  /* The same count as the month blocks below. */
  return `${months} Monate`;
}

/**
 * The goal as it stands: a bar for what is saved (striped: about to be added), and below it
 * one block for each month that is left, with the pace it takes. Every figure is calculated.
 */
export function GoalPlanCard({ title, targetMinor, savedMinor, pendingMinor = 0, plan }: {
  title: string;
  targetMinor: number;
  savedMinor: number;
  pendingMinor?: number;
  plan: GoalPlan;
}) {
  const width = (minor: number) => (targetMinor ? Math.min(100, (minor / targetMinor) * 100) : 0);
  const savedWidth = width(savedMinor);
  const pendingWidth = Math.min(100 - savedWidth, width(pendingMinor));
  const short = plan.daysLeft !== null && plan.daysLeft < 45;
  const pace = short ? plan.perWeekMinor : plan.perMonthMinor;
  const blocks = plan.state === "open" && plan.months && plan.months > 1 && plan.months <= MAX_BLOCKS ? plan.months : 0;

  return (
    <div className="ui-plan" data-state={plan.state}>
      <div className="ui-plan-head">
        <div>
          <span className="ui-plan-title">{title || "Dein neues Ziel"}</span>
          <p className="ui-plan-figure">
            <b>{formatEuro(savedMinor)}</b>
            <span>{targetMinor ? `von ${formatEuro(targetMinor)}` : "Zielbetrag fehlt noch"}</span>
          </p>
        </div>
        <span className="ui-plan-percent">{plan.percent} %</span>
      </div>

      <div className="ui-plan-bar" role="progressbar" aria-label="Fortschritt" aria-valuemin={0} aria-valuemax={100} aria-valuenow={plan.percent}>
        <span className="ui-plan-fill" style={{ width: `${savedWidth}%` }} />
        {pendingWidth > 0 ? <span className="ui-plan-pending" style={{ left: `${savedWidth}%`, width: `${pendingWidth}%` }} /> : null}
        <i style={{ left: "25%" }} /><i style={{ left: "50%" }} /><i style={{ left: "75%" }} />
      </div>

      {plan.state === "empty" ? (
        <p className="ui-plan-note">Gib Betrag und Datum ein, dann siehst du, was pro Monat zusammenkommen muss.</p>
      ) : plan.state === "reached" ? (
        <p className="ui-plan-note">Geschafft. Der ganze Betrag ist zugeordnet.</p>
      ) : (
        <dl className="ui-plan-stats">
          <div><dt>Es fehlen</dt><dd>{formatEuro(plan.remainingMinor)}</dd></div>
          <div><dt>{plan.state === "overdue" ? "Frist vorbei" : "Zeit"}</dt><dd>{plan.daysLeft === null ? "–" : timeLeft(plan.daysLeft, plan.months)}</dd></div>
          <div><dt>{short ? "Pro Woche" : "Pro Monat"}</dt><dd>{pace === null || plan.state === "overdue" ? "–" : formatEuro(pace)}</dd></div>
        </dl>
      )}

      {blocks ? (
        <div className="ui-plan-months">
          <div aria-hidden="true">
            {Array.from({ length: blocks }, (_, index) => <span key={`${blocks}-${index}`} style={{ "--step": index } as CSSProperties} />)}
          </div>
          <small>{blocks} Monatsschritte bis zum Zieldatum</small>
        </div>
      ) : null}
    </div>
  );
}

"use client";

import type { ReactNode } from "react";
import { Card, GoalLine, List, Status } from "@/components/kit";
import type { GoalInsight } from "@/features/goals/actions/insights";
import { estimateGoal, estimateMonth } from "@/features/goals/pace";
import type { GoalPlan } from "@/lib/finance/goal-plan";
import { formatEuro } from "@/lib/ledger/format";
import { formatGermanDate } from "@/lib/ui/calendar";

export type GoalItem = {
  id: string;
  title: string;
  targetMinor: number;
  savedMinor: number;
  deadline: string;
  plan: GoalPlan;
};

function timeNote(plan: GoalPlan) {
  if (plan.state !== "open" || plan.daysLeft === null) return "";
  if (plan.daysLeft === 0) return " · heute fällig";
  return ` · noch ${plan.daysLeft} ${plan.daysLeft === 1 ? "Tag" : "Tage"}`;
}

/** What is still missing and what it takes. The weekly figure is plain arithmetic up to the due date. */
function Pace({ plan }: { plan: GoalPlan }) {
  if (plan.state === "reached") return <Status tone="success">Erreicht</Status>;
  if (plan.state === "overdue") {
    return <span className="planning-goal-pace"><Status tone="danger">Frist vorbei</Status> <b>Es fehlen {formatEuro(plan.remainingMinor)}</b></span>;
  }
  return (
    <span className="planning-goal-pace">
      <b>Es fehlen {formatEuro(plan.remainingMinor)}</b>
      {plan.perWeekMinor === null ? null : plan.daysLeft !== null && plan.daysLeft <= 7
        ? <span>diese Woche nötig</span>
        : <span>{formatEuro(plan.perWeekMinor)} pro Woche nötig</span>}
    </span>
  );
}

function Detail({ goal, insight, today }: { goal: GoalItem; insight?: GoalInsight; today: string }) {
  const estimate = insight
    ? estimateGoal({ contributions: insight.contributions, remainingMinor: goal.plan.remainingMinor, today, deadline: goal.deadline })
    : null;
  return (
    <span className="planning-goal-detail">
      <span>{formatEuro(goal.savedMinor)} von {formatEuro(goal.targetMinor)} · bis {formatGermanDate(goal.deadline)}{timeNote(goal.plan)}</span>
      <Pace plan={goal.plan} />
      {estimate ? (
        <span>Schätzung bei bisherigem Tempo: etwa {estimateMonth(estimate)}{estimate.beforeDeadline ? "" : ", also nach der Frist"}</span>
      ) : null}
      {insight ? <span>{insight.visibility === "students" ? "Für Schülerinnen und Schüler sichtbar" : "Nur für das Komitee sichtbar"}</span> : null}
    </span>
  );
}

export function GoalList({ title, goals, insights, today, onOpen }: {
  title?: ReactNode;
  goals: ReadonlyArray<GoalItem>;
  insights?: Readonly<Record<string, GoalInsight>>;
  today: string;
  /** Only for people who may change goals; without it the rows are plain. */
  onOpen?: (id: string) => void;
}) {
  return (
    <Card title={title} count={title ? goals.length : undefined} flush clip>
      <List>
        {goals.map((goal) => {
          const line = (
            <GoalLine
              title={goal.title}
              progress={goal.plan.percent}
              tone={goal.plan.state === "reached" ? "success" : undefined}
              detail={<Detail goal={goal} insight={insights?.[goal.id]} today={today} />}
            />
          );
          return onOpen
            ? <button type="button" className="ui-goal-row" key={goal.id} onClick={() => onOpen(goal.id)}>{line}</button>
            : <div className="ui-goal-row planning-goal-static" key={goal.id}>{line}</div>;
        })}
      </List>
    </Card>
  );
}

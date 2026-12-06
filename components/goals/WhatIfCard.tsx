"use client";

import { useState } from "react";
import { Card, Facts, Field, Select, Button } from "@/components/kit";
import type { GoalInsight } from "@/features/goals/actions/insights";
import { estimateGoal, estimateMonth } from "@/features/goals/pace";
import { deadlineComparison, monthlyFromWeekly, whatIfMonthly } from "@/features/goals/what-if";
import { parseContributionAmountMinor } from "@/features/contributions/status";
import { contributionAmountText } from "@/components/contributions/shared";
import { formatEuro } from "@/lib/ledger/format";
import { formatGermanDate } from "@/lib/ui/calendar";
import type { GoalItem } from "./GoalList";

const PRESETS = [25_00, 50_00, 100_00, 250_00];

/**
 * A play area: how fast would a goal be reached if the same amount came in each month? The
 * answer is a calculation, not a forecast, and says so. It changes nothing in the data.
 */
export function WhatIfCard({ goals, insights, today }: {
  /** Goals that still miss money. */
  goals: ReadonlyArray<GoalItem>;
  insights?: Readonly<Record<string, GoalInsight>>;
  today: string;
}) {
  const [requestedId, setRequestedId] = useState("");
  const [typed, setTyped] = useState<Record<string, string>>({});
  const goal = goals.find((item) => item.id === requestedId) ?? goals[0];
  if (!goal) return null;

  const needed = goal.plan.state === "open" ? goal.plan.perMonthMinor : null;
  const insight = insights?.[goal.id];
  const estimate = insight
    ? estimateGoal({ contributions: insight.contributions, remainingMinor: goal.plan.remainingMinor, today, deadline: goal.deadline })
    : null;
  const usual = estimate ? monthlyFromWeekly(estimate.perWeekMinor) : null;
  /* Until a person types, the first answer is what it takes to make the deadline. */
  const text = typed[goal.id] ?? (needed ? contributionAmountText(needed) : "");
  const monthly = parseContributionAmountMinor(text);
  const result = monthly ? whatIfMonthly({ remainingMinor: goal.plan.remainingMinor, monthlyMinor: monthly, today, deadline: goal.deadline }) : null;
  const set = (minor: number) => setTyped((value) => ({ ...value, [goal.id]: contributionAmountText(minor) }));

  const chips: { label: string; minor: number }[] = [
    ...(needed ? [{ label: "Bis zur Frist nötig", minor: needed }] : []),
    ...(usual && usual > 0 ? [{ label: "Wie bisher", minor: usual }] : []),
    ...PRESETS.map((minor) => ({ label: formatEuro(minor).replace(",00", ""), minor })),
  ];

  return (
    <Card
      className="planning-whatif"
      title="Was wäre wenn?"
      description="Probiert aus, wie schnell ihr am Ziel seid, wenn ihr jeden Monat gleich viel sammelt. Das ändert nichts an euren Zahlen."
    >
      <div className="planning-whatif-body">
        {goals.length > 1 ? (
          <Field label="Ziel">
            <Select
              aria-label="Ziel für die Rechnung"
              value={goal.id}
              onChange={setRequestedId}
              options={goals.map((item) => ({ value: item.id, label: item.title }))}
            />
          </Field>
        ) : null}

        <Field label="Das kommt jeden Monat dazu" error={text.trim() && !monthly ? "Gib einen Betrag über 0 € ein, zum Beispiel 50 oder 12,50." : undefined}>
          <span className="ui-input-wrap">
            <input
              className="ui-input"
              inputMode="decimal"
              autoComplete="off"
              value={text}
              onChange={(event) => setTyped((value) => ({ ...value, [goal.id]: event.target.value }))}
            />
            <span className="ui-input-suffix" aria-hidden="true">€</span>
          </span>
        </Field>

        <div className="planning-whatif-chips" role="group" aria-label="Beträge zum Ausprobieren">
          {chips.map((chip) => (
            <Button key={chip.label} size="sm" variant={monthly === chip.minor ? "primary" : "secondary"} aria-pressed={monthly === chip.minor} onClick={() => set(chip.minor)}>
              {chip.label}
            </Button>
          ))}
        </div>

        <div className="planning-whatif-result" aria-live="polite">
          {result ? (
            <>
              <p className="planning-whatif-answer">Etwa {estimateMonth(result)}</p>
              <p>
                Wenn jeden Monat {formatEuro(monthly!)} dazukommen, ist „{goal.title}“ nach {result.months} {result.months === 1 ? "Monat" : "Monaten"} geschafft.
                {" "}{deadlineComparison(result)}
              </p>
            </>
          ) : monthly ? (
            <p>Bei {formatEuro(monthly)} pro Monat dauert es mehr als zehn Jahre. Probiere einen höheren Betrag.</p>
          ) : (
            <p>Gib einen Betrag ein, dann siehst du, wann das Ziel erreicht wäre.</p>
          )}
        </div>

        <Facts
          items={[
            { label: "Es fehlen noch", value: formatEuro(goal.plan.remainingMinor) },
            { label: "Frist", value: formatGermanDate(goal.deadline) },
            ...(needed ? [{ label: "Bis zur Frist nötig", value: `${formatEuro(needed)} pro Monat` }] : []),
            ...(usual && usual > 0 ? [{ label: "Bisher (Schätzung)", value: `etwa ${formatEuro(usual)} pro Monat` }] : []),
          ]}
        />
        <p className="ui-hint">Das ist eine Rechnung, keine Vorhersage. Sie geht nur auf, wenn wirklich jeden Monat so viel dazukommt.</p>
      </div>
    </Card>
  );
}

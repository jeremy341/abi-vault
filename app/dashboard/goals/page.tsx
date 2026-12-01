"use client";

import { Plus, Target } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { Alert, Button, Card, EmptyState, GoalLine, Hero, List, Meter, Page, SkeletonRows } from "@/components/kit";
import { useAccess } from "@/components/auth/AccessProvider";
import { EventBudget } from "@/features/event-budgets/EventBudget";
import { GoalDialog } from "@/components/goals/GoalDialog";
import { LoadingStatus, LoadingText } from "@/components/ui/loading-state";
import { getDashboardSnapshot } from "@/features/finance/actions/queries";
import { cachedFinanceQuery, getFinanceCacheState, invalidateFinanceQuery } from "@/lib/finance/client-cache";
import { planGoal } from "@/lib/finance/goal-plan";
import { todayIso } from "@/lib/ui/calendar";

type Goal = {
  id: string;
  title: string;
  target: number;
  saved: number;
  progress: number;
  date: string;
  deadline: string;
  targetMinor: number;
  savedMinor: number;
};

type DashboardResult = Awaited<ReturnType<typeof getDashboardSnapshot>>;

function toGoals(result: DashboardResult | undefined): Goal[] {
  if (!result?.ok) return [];
  return result.goals.map((goal) => {
    const targetMinor = Number(goal.target_amount_minor);
    const savedMinor = Number(goal.saved_amount_minor);
    return {
      id: goal.id,
      title: goal.title,
      target: targetMinor / 100,
      saved: savedMinor / 100,
      progress: planGoal({ targetMinor, savedMinor, deadline: goal.deadline, today: todayIso() }).percent,
      date: new Date(`${goal.deadline}T00:00:00`).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" }),
      deadline: goal.deadline,
      targetMinor,
      savedMinor,
    };
  });
}

const euro = new Intl.NumberFormat("de-DE", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});
const euroPrecise = new Intl.NumberFormat("de-DE", {
  style: "currency",
  currency: "EUR",
  minimumFractionDigits: 2,
});

export default function GoalsPage() {
  const { can } = useAccess();
  const mayManage = can("manageGoals");
  const { userId, orgId } = useAuth();
  const cacheScope = `${orgId ?? "no-org"}:${userId ?? "anonymous"}`;
  const initialSnapshot = getFinanceCacheState<DashboardResult>("dashboard-snapshot", cacheScope);
  const [goals, setGoals] = useState<Goal[]>(() => toGoals(initialSnapshot.data));
  const [loading, setLoading] = useState(!initialSnapshot.data?.ok);
  const [loadError, setLoadError] = useState("");
  /* Null: closed. "new" or a goal id: the dialog is open for it. */
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const result = await cachedFinanceQuery("dashboard-snapshot", getDashboardSnapshot, { scope: cacheScope });
      if (!result.ok) throw new Error("load");
      setGoals(toGoals(result));
      setLoadError("");
    } catch {
      setLoadError("Die Ziele konnten nicht geladen werden.");
    } finally {
      setLoading(false);
    }
  }, [cacheScope]);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  function reload() {
    invalidateFinanceQuery("goals", "dashboard-snapshot", "report-snapshot");
    void load();
  }

  const totalTarget = useMemo(
    () => goals.reduce((sum, goal) => sum + goal.target, 0),
    [goals],
  );
  const totalSaved = useMemo(
    () => goals.reduce((sum, goal) => sum + goal.saved, 0),
    [goals],
  );
  const overallProgress = totalTarget
    ? Math.round((totalSaved / totalTarget) * 100)
    : 0;

  const pending = loading && !goals.length;
  const dayOf = (value: string) => {
    const [day, month, year] = value.split(".").map(Number);
    return new Date(year, month - 1, day).getTime();
  };
  const nextDeadline = goals.filter((goal) => goal.progress < 100).sort((a, b) => dayOf(a.date) - dayOf(b.date))[0];
  const editing = goals.find((goal) => goal.id === open) ?? null;

  return (
    <Page
      title="Ziele"
      aria-busy={loading}
      actions={mayManage ? (
        <Button variant="primary" onClick={() => setOpen("new")} disabled={loading}>
          <Plus aria-hidden="true" /> Ziel hinzufügen
        </Button>
      ) : undefined}
    >
      <LoadingStatus loading={loading} label="Ziele werden geladen…" />
      {loadError ? <Alert tone="danger">{loadError}</Alert> : null}

      {pending ? (
        <Card flush><SkeletonRows rows={3} label="Ziele werden geladen…" /></Card>
      ) : loadError && !goals.length ? null : !goals.length ? (
        <Card>
          <EmptyState
            icon={<Target />}
            title="Noch kein Sparziel"
            description={mayManage ? "Legt fest, wofür ihr sammelt, und bis wann." : "Sobald das Komitee ein Ziel für alle freigibt, siehst du es hier."}
            action={mayManage ? <Button variant="primary" onClick={() => setOpen("new")}>Ziel hinzufügen</Button> : undefined}
          />
        </Card>
      ) : (
        <>
          <Hero
            label="Insgesamt gespart"
            value={<LoadingText loading={pending}>{euroPrecise.format(totalSaved)}</LoadingText>}
            facts={[
              { label: "Erreicht", value: `${overallProgress} %`, detail: `von ${euro.format(totalTarget)} Zielsumme` },
              { label: "Nächste Frist", value: nextDeadline?.date ?? "–", detail: nextDeadline?.title ?? "Keine offene Frist" },
            ]}
          >
            <Meter value={overallProgress} label={`Alle Ziele: ${overallProgress} Prozent`} />
          </Hero>

          <Card flush clip>
            <List>
              {goals.map((goal) => (
                mayManage ? (
                  <button type="button" className="ui-goal-row" key={goal.id} onClick={() => setOpen(goal.id)}>
                    <GoalLine
                      title={goal.title}
                      progress={goal.progress}
                      tone={goal.progress >= 100 ? "success" : undefined}
                      detail={`${euroPrecise.format(goal.saved)} von ${euroPrecise.format(goal.target)} · bis ${goal.date}`}
                    />
                  </button>
                ) : (
                  <div className="ui-goal-row" key={goal.id}>
                    <GoalLine
                      title={goal.title}
                      progress={goal.progress}
                      tone={goal.progress >= 100 ? "success" : undefined}
                      detail={`${euroPrecise.format(goal.saved)} von ${euroPrecise.format(goal.target)} · bis ${goal.date}`}
                    />
                  </div>
                )
              ))}
            </List>
          </Card>
        </>
      )}

      {mayManage ? <EventBudget key={cacheScope} /> : null}

      {open === "new" || editing ? (
        <GoalDialog
          key={open}
          goal={editing ? { id: editing.id, title: editing.title, targetMinor: editing.targetMinor, savedMinor: editing.savedMinor, deadline: editing.deadline } : null}
          onClose={() => setOpen(null)}
          onChanged={reload}
        />
      ) : null}
    </Page>
  );
}

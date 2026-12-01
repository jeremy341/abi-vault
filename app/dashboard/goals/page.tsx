"use client";

import { CalendarPlus, Plus, Target } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { Alert, Button, Card, EmptyState, Hero, Meter, Page, SkeletonRows, type HeroFact } from "@/components/kit";
import { useAccess } from "@/components/auth/AccessProvider";
import { EventBudget } from "@/features/event-budgets/EventBudget";
import { GoalDialog } from "@/components/goals/GoalDialog";
import { CalendarExportDialog } from "@/components/contributions/CalendarExportDialog";
import { GoalList, type GoalItem } from "@/components/goals/GoalList";
import { WhatIfCard } from "@/components/goals/WhatIfCard";
import { LoadingStatus } from "@/components/ui/loading-state";
import { getDashboardSnapshot } from "@/features/finance/actions/queries";
import { berlinTodayIso } from "@/features/contributions/status";
import { getGoalInsights, type GoalInsight } from "@/features/goals/actions/insights";
import { goalDeadlineEvents } from "@/features/goals/calendar";
import { cachedFinanceQuery, getFinanceCacheState, invalidateFinanceQuery } from "@/lib/finance/client-cache";
import { planGoal } from "@/lib/finance/goal-plan";
import { formatEuro } from "@/lib/ledger/format";

type DashboardResult = Awaited<ReturnType<typeof getDashboardSnapshot>>;

function toGoals(result: DashboardResult | undefined): GoalItem[] {
  if (!result?.ok) return [];
  const today = berlinTodayIso();
  return result.goals
    .map((goal) => {
      const targetMinor = Number(goal.target_amount_minor);
      const savedMinor = Number(goal.saved_amount_minor);
      return {
        id: goal.id,
        title: goal.title,
        deadline: goal.deadline,
        targetMinor,
        savedMinor,
        plan: planGoal({ targetMinor, savedMinor, deadline: goal.deadline, today }),
      };
    })
    .sort((left, right) => left.deadline.localeCompare(right.deadline));
}

function heroFacts(goals: ReadonlyArray<GoalItem>): HeroFact[] {
  const running = goals.filter((goal) => goal.plan.state === "open" || goal.plan.state === "overdue");
  const onTime = running.filter((goal) => goal.plan.state === "open" && goal.plan.perWeekMinor !== null);
  const missing = running.reduce((sum, goal) => sum + goal.plan.remainingMinor, 0);
  const target = goals.reduce((sum, goal) => sum + goal.targetMinor, 0);
  return [
    { label: "Es fehlen", value: formatEuro(missing), detail: `Zielsumme ${formatEuro(target)}` },
    onTime.length
      ? {
        label: "Pro Woche nötig",
        value: formatEuro(onTime.reduce((sum, goal) => sum + (goal.plan.perWeekMinor ?? 0), 0)),
        detail: onTime.length === 1 ? "Für 1 Ziel bis zur Frist" : `Für ${onTime.length} Ziele bis zur jeweiligen Frist`,
      }
      : { label: "Erreicht", value: `${goals.length - running.length} von ${goals.length}`, detail: "Ziele" },
  ];
}

export default function GoalsPage() {
  const { can } = useAccess();
  const mayManage = can("manageGoals");
  const { userId, orgId } = useAuth();
  const cacheScope = `${orgId ?? "no-org"}:${userId ?? "anonymous"}`;
  const initialSnapshot = getFinanceCacheState<DashboardResult>("dashboard-snapshot", cacheScope);
  const [goals, setGoals] = useState<GoalItem[]>(() => toGoals(initialSnapshot.data));
  const [insights, setInsights] = useState<Record<string, GoalInsight>>();
  const [loading, setLoading] = useState(!initialSnapshot.data?.ok);
  const [loadError, setLoadError] = useState("");
  /* Null: closed. "new" or a goal id: the dialog is open for it. */
  const [open, setOpen] = useState<string | null>(null);
  const [calendarOpen, setCalendarOpen] = useState(false);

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

  /* Visibility and estimate are extras: without them the list is still complete. */
  const loadInsights = useCallback(async () => {
    if (!mayManage) return;
    const result = await getGoalInsights().catch(() => null);
    setInsights(result?.ok ? result.insights : undefined);
  }, [mayManage]);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  useEffect(() => {
    void Promise.resolve().then(loadInsights);
  }, [loadInsights]);

  function reload() {
    invalidateFinanceQuery("goals", "dashboard-snapshot", "report-snapshot");
    void load();
    void loadInsights();
  }

  const today = berlinTodayIso();
  const totalTarget = useMemo(() => goals.reduce((sum, goal) => sum + goal.targetMinor, 0), [goals]);
  const totalSaved = useMemo(() => goals.reduce((sum, goal) => sum + goal.savedMinor, 0), [goals]);
  const overall = totalTarget ? Math.min(100, Math.floor((totalSaved / totalTarget) * 100)) : 0;
  const running = goals.filter((goal) => goal.plan.state !== "reached");
  const reached = goals.filter((goal) => goal.plan.state === "reached");
  const editing = goals.find((goal) => goal.id === open) ?? null;
  const pending = loading && !goals.length;
  const onOpen = mayManage ? setOpen : undefined;
  /* Goals that still miss money, for the what-if card. */
  const missing = running.filter((goal) => goal.plan.remainingMinor > 0);
  const hasCalendar = goals.some((goal) => goal.plan.state === "open");

  return (
    <Page
      title="Ziele"
      description={mayManage
        ? "Hier legt ihr fest, wofür ihr sammelt, wie viel und bis wann. Ihr seht, wie weit ihr seid und was pro Woche noch nötig ist."
        : "Hier siehst du, wofür die Klasse sammelt, wie weit ihr seid und bis wann das Geld da sein soll."}
      aria-busy={loading}
      actions={(
        <>
          {hasCalendar ? (
            <Button onClick={() => setCalendarOpen(true)}><CalendarPlus aria-hidden="true" /> In den Kalender</Button>
          ) : null}
          {mayManage ? (
            <Button variant="primary" onClick={() => setOpen("new")} disabled={loading}>
              <Plus aria-hidden="true" /> Ziel hinzufügen
            </Button>
          ) : null}
        </>
      )}
    >
      <LoadingStatus loading={loading} label="Ziele werden geladen…" />
      {loadError ? <Alert tone="danger" action={<Button size="sm" onClick={reload}>Erneut laden</Button>}>{loadError}</Alert> : null}

      {pending ? (
        <Card flush><SkeletonRows rows={3} label="Ziele werden geladen…" /></Card>
      ) : loadError && !goals.length ? null : !goals.length ? (
        <Card>
          <EmptyState
            icon={<Target />}
            title="Noch kein Sparziel"
            description={mayManage
              ? "Legt fest, wofür ihr sammelt, wie viel und bis wann. Danach ordnet ihr dem Ziel Einnahmen zu und seht, wie viel pro Woche noch nötig ist."
              : "Sobald das Komitee ein Ziel für alle sichtbar anlegt, siehst du es hier."}
            action={mayManage ? <Button variant="primary" onClick={() => setOpen("new")}>Ziel hinzufügen</Button> : undefined}
          />
        </Card>
      ) : (
        <>
          {/* A single goal says all of this in its own row. */}
          {goals.length > 1 ? (
            <Hero label={`Insgesamt gespart · ${overall} %`} value={formatEuro(totalSaved)} facts={heroFacts(goals)}>
              <Meter value={overall} label={`Alle Ziele: ${overall} Prozent`} />
            </Hero>
          ) : null}

          {running.length ? <GoalList title={reached.length ? "Laufend" : undefined} goals={running} insights={insights} today={today} onOpen={onOpen} /> : null}
          {reached.length ? <GoalList title="Erreicht" goals={reached} insights={insights} today={today} onOpen={onOpen} /> : null}
          {missing.length ? <WhatIfCard goals={missing} insights={insights} today={today} /> : null}
        </>
      )}

      {calendarOpen ? (
        <CalendarExportDialog
          title="Fristen in den Kalender"
          description="Die Frist jedes Ziels, das noch läuft."
          events={goalDeadlineEvents(goals, berlinTodayIso())}
          fileName="ziele.ics"
          calendarName="Abi Vault: Ziele"
          onClose={() => setCalendarOpen(false)}
        />
      ) : null}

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

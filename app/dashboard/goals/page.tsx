"use client";

import { Plus, Target } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { Alert, Button, Card, EmptyState, Facts, Field, Hero, Meter, ModalBody, ModalCancel, ModalFooter, ModalHeader, Page, Ratio, SkeletonRows } from "@/components/kit";
import { Dialog } from "@/components/ui/dialog";
import { LoadingStatus, LoadingText } from "@/components/ui/loading-state";
import { getDashboardSnapshot } from "@/features/finance/actions/queries";
import { createGoal } from "@/features/goals/actions/goals";
import { archiveGoal, updateGoal } from "@/features/goals/actions/goal-mutations";
import { cachedFinanceQuery, getFinanceCacheState, invalidateFinanceQuery } from "@/lib/finance/client-cache";

type Goal = {
  id: string;
  title: string;
  target: number;
  saved: number;
  progress: number;
  date: string;
};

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
  const { userId, orgId } = useAuth();
  const cacheScope = `${orgId ?? "no-org"}:${userId ?? "anonymous"}`;
  type DashboardResult = Awaited<ReturnType<typeof getDashboardSnapshot>>;
  const initialSnapshot = getFinanceCacheState<DashboardResult>("dashboard-snapshot", cacheScope);
  const initialGoals = initialSnapshot.data?.ok ? initialSnapshot.data.goals : [];
  const [goals, setGoals] = useState<Goal[]>(() => initialGoals.map((goal) => {
    const target = Number(goal.target_amount_minor) / 100;
    const saved = Number(goal.saved_amount_minor) / 100;
    return {
      id: goal.id,
      title: goal.title,
      target,
      saved,
      progress: target ? Math.round((saved / target) * 100) : 0,
      date: new Date(`${goal.deadline}T00:00:00`).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" }),
    };
  }));
  const [loading, setLoading] = useState(!initialSnapshot.data?.ok);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingGoalIndex, setEditingGoalIndex] = useState<number | null>(null);

  const [goalName, setGoalName] = useState("");
  const [targetAmount, setTargetAmount] = useState("");
  const [deadline, setDeadline] = useState("");
  const [formError, setFormError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const idempotencyKey = useRef<string | null>(null);
  useEffect(() => {
    let active = true;
    cachedFinanceQuery("dashboard-snapshot", getDashboardSnapshot, { scope: cacheScope })
      .then((result) => {
        if (!active) return;
        if (!result.ok) {
          setLoadError("Die Ziele konnten nicht geladen werden.");
          return;
        }
        setGoals(result.goals.map((goal) => {
          const target = Number(goal.target_amount_minor) / 100;
          const saved = Number(goal.saved_amount_minor) / 100;
          return {
            id: goal.id,
            title: goal.title,
            target,
            saved,
            progress: target ? Math.round((saved / target) * 100) : 0,
            date: new Date(`${goal.deadline}T00:00:00`).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" }),
          };
        }));
      })
      .catch(() => {
        if (active) setLoadError("Die Ziele konnten nicht geladen werden.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [cacheScope]);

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

  function closeModal() {
    setModalOpen(false);
    setEditingGoalIndex(null);
    setGoalName("");
    setTargetAmount("");
    setDeadline("");
    setFormError("");
  }

  function openAddModal() {
    setEditingGoalIndex(null);
    setGoalName("");
    setTargetAmount("");
    setDeadline("");
    setFormError("");
    setModalOpen(true);
  }

  function openEditModal(goal: Goal, index: number) {
    setEditingGoalIndex(index);
    setGoalName(goal.title);
    setTargetAmount(goal.target.toString());

    // Convert DD.MM.YYYY to YYYY-MM-DD for date input
    const parts = goal.date.split(".");
    if (parts.length === 3) {
      setDeadline(`${parts[2]}-${parts[1]}-${parts[0]}`);
    } else {
      setDeadline(goal.date);
    }
    setFormError("");
    setModalOpen(true);
  }

  async function handleSaveGoal(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setFormError("");
    idempotencyKey.current ??= `goal-${crypto.randomUUID()}`;
    try {
    const formData = new FormData(event.currentTarget);
    const submittedName = String(formData.get("goalName") ?? "").trim();
    const submittedDeadline = String(formData.get("deadline") ?? "");
    const submittedTargetAmount = String(formData.get("targetAmount") ?? "");
    const target = Number(submittedTargetAmount.replace(",", "."));
    const saved = editingGoalIndex !== null ? goals[editingGoalIndex]?.saved ?? 0 : 0;

    if (!submittedName || !target || target <= 0 || !submittedDeadline) {
      setFormError(
        "Bitte Name, Zielbetrag und Zieldatum vollständig ausfüllen.",
      );
      return;
    }
    const [year, month, day] = submittedDeadline.split("-");
    const formattedDate = `${day}.${month}.${year}`;
    const progress = Math.round((saved / target) * 100);

    if (editingGoalIndex !== null) {
      const currentGoal = goals[editingGoalIndex];
      if (currentGoal && /^[0-9a-f-]{36}$/i.test(currentGoal.id)) {
        const result = await updateGoal({
          goalId: currentGoal.id,
          title: submittedName,
          description: null,
          targetAmount: submittedTargetAmount,
          deadline: submittedDeadline,
          reason: "Ziel im Ziel-Dialog aktualisiert",
        });
        if (!result.ok) {
          setFormError("Das Ziel konnte nicht gespeichert werden.");
          return;
        }
      }
      // Update existing goal
      setGoals((current) =>
        current.map((g, idx) =>
          idx === editingGoalIndex
            ? {
              id: g.id,
              title: submittedName,
              target,
              saved,
              progress,
              date: formattedDate,
            }
            : g,
        ),
      );
    } else {
      const result = await createGoal({
        title: submittedName,
        description: null,
        targetAmount: submittedTargetAmount,
        deadline: submittedDeadline,
        visibility: "private",
        idempotencyKey: idempotencyKey.current,
      });
      if (!result.success) {
        setFormError("Das Ziel konnte nicht gespeichert werden.");
        return;
      }
      // Add new goal
      setGoals((current) => [
        ...current,
        {
          id: result.data.id,
          title: submittedName,
          target,
          saved,
          progress,
          date: formattedDate,
        },
      ]);
    }
    invalidateFinanceQuery("goals", "dashboard-snapshot", "report-snapshot");
    idempotencyKey.current = null;
    closeModal();
    } catch {
      setFormError("Das Ziel konnte nicht gespeichert werden.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteGoal() {
    if (editingGoalIndex === null || saving) return;
    setSaving(true);
    try {
      const currentGoal = goals[editingGoalIndex];
      if (/^[0-9a-f-]{36}$/i.test(currentGoal.id)) {
        const result = await archiveGoal({
          goalId: currentGoal.id,
          reason: "Ziel im Ziel-Dialog archiviert",
        });
        if (!result.ok) {
          setFormError("Das Ziel konnte nicht archiviert werden.");
          return;
        }
      }
      setGoals((current) => current.filter((_, idx) => idx !== editingGoalIndex));
      invalidateFinanceQuery("goals", "dashboard-snapshot", "report-snapshot");
      closeModal();
    } finally {
      setSaving(false);
    }
  }

  const pending = loading && !goals.length;
  const open = Math.max(0, totalTarget - totalSaved);
  const dayOf = (value: string) => {
    const [day, month, year] = value.split(".").map(Number);
    return new Date(year, month - 1, day).getTime();
  };
  const nextDeadline = goals.filter((goal) => goal.progress < 100).sort((a, b) => dayOf(a.date) - dayOf(b.date))[0];
  const editingGoal = editingGoalIndex !== null ? goals[editingGoalIndex] : undefined;

  return (
    <Page
      title="Ziele"
      eyebrow="Abi 2026"
      aria-busy={loading}
      actions={
        <Button variant="primary" onClick={openAddModal} disabled={loading}>
          <Plus aria-hidden="true" /> Ziel hinzufügen
        </Button>
      }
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
            description="Legt fest, wofür ihr sammelt, und bis wann."
            action={<Button variant="primary" onClick={openAddModal}>Ziel hinzufügen</Button>}
          />
        </Card>
      ) : (
        <>
          <Hero
            label="Insgesamt gespart"
            value={<LoadingText loading={pending}>{euroPrecise.format(totalSaved)}</LoadingText>}
            facts={[
              { label: "Zielsumme", value: euro.format(totalTarget), detail: "Alle aktiven Ziele" },
              { label: "Erreicht", value: `${overallProgress} %`, detail: `${euro.format(open)} offen` },
              { label: "Aktive Ziele", value: String(goals.length), detail: `${goals.filter((goal) => goal.progress >= 100).length} erreicht` },
              { label: "Nächste Frist", value: nextDeadline?.date ?? "–", detail: nextDeadline?.title ?? "Keine offene Frist" },
            ]}
          >
            <Ratio
              a={{ label: "Gespart", amount: totalSaved, text: euro.format(totalSaved) }}
              b={{ label: "Offen", amount: open, text: euro.format(open) }}
            />
          </Hero>

          <div className="ui-grid">
            {goals.map((goal, index) => (
              <button type="button" className="ui-card ui-goal" key={goal.id} onClick={() => openEditModal(goal, index)}>
                <span className="ui-goal-title">{goal.title}</span>
                <span className="ui-goal-percent">{goal.progress} %</span>
                <Meter value={goal.progress} tone={goal.progress >= 100 ? "success" : undefined} label={`${goal.title}: ${goal.progress} Prozent`} />
                <span className="ui-goal-amounts">
                  <b>{euroPrecise.format(goal.saved)}</b> von {euroPrecise.format(goal.target)}
                </span>
                <span className="ui-goal-foot">
                  <span>Bis {goal.date}</span>
                  <span>{goal.progress >= 100 ? "Erreicht" : `${euro.format(Math.max(0, goal.target - goal.saved))} offen`}</span>
                </span>
              </button>
            ))}
          </div>
        </>
      )}

      {modalOpen ? (
        <Dialog label={editingGoal ? "Ziel bearbeiten" : "Ziel hinzufügen"} onClose={closeModal}>
          <ModalHeader title={editingGoal ? "Ziel bearbeiten" : "Neues Ziel"} closeDisabled={saving} />
          <form onSubmit={handleSaveGoal} noValidate>
            <ModalBody className="ui-form">
              <Field label="Zielname">
                <input className="ui-input" name="goalName" required placeholder="z. B. Abiball Location" value={goalName} onChange={(event) => { setGoalName(event.target.value); setFormError(""); }} />
              </Field>
              <div className="ui-field-grid">
                <Field label="Zielbetrag">
                  <span className="ui-input-wrap">
                    <input className="ui-input" name="targetAmount" inputMode="decimal" required placeholder="0,00" value={targetAmount} onChange={(event) => { setTargetAmount(event.target.value); setFormError(""); }} />
                    <span className="ui-input-suffix" aria-hidden="true">€</span>
                  </span>
                </Field>
                <Field label="Zieldatum">
                  <input className="ui-input" name="deadline" type="date" required value={deadline} onChange={(event) => { setDeadline(event.target.value); setFormError(""); }} />
                </Field>
              </div>
              {editingGoal ? (
                <Facts items={[{ label: "Bereits gespart (aus zugeordneten Beiträgen)", value: euroPrecise.format(editingGoal.saved) }]} />
              ) : null}
              {formError ? <Alert tone="danger">{formError}</Alert> : null}
            </ModalBody>
            <ModalFooter>
              {editingGoal ? (
                <Button variant="danger" data-push="start" onClick={handleDeleteGoal} disabled={saving}>Ziel archivieren</Button>
              ) : null}
              <ModalCancel disabled={saving} />
              <Button type="submit" variant="primary" disabled={saving} aria-busy={saving}>
                {saving ? "Wird gespeichert …" : editingGoal ? "Änderungen speichern" : "Ziel anlegen"}
              </Button>
            </ModalFooter>
          </form>
        </Dialog>
      ) : null}
    </Page>
  );
}

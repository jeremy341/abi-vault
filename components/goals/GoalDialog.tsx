"use client";

import { Check, Trash2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Button, DateField, Field, FormError, List, ModalBody, ModalCancel, ModalFooter, ModalHeader, Row, Select } from "@/components/kit";
import { Dialog } from "@/components/ui/dialog";
import { createGoal, createGoalContribution } from "@/features/goals/actions/goals";
import { getGoalMoney, removeGoalContribution, type GoalContributionItem, type OpenIncome } from "@/features/goals/actions/contributions";
import { archiveGoal, updateGoal } from "@/features/goals/actions/goal-mutations";
import { estimateGoal, estimateMonth } from "@/features/goals/pace";
import { planGoal } from "@/lib/finance/goal-plan";
import { parseEuroToMinor } from "@/lib/finance/money";
import { formatEuro } from "@/lib/ledger/format";
import { addMonths, formatGermanDate, todayIso } from "@/lib/ui/calendar";
import { GoalMoneyRetryAlert } from "./GoalMoneyRetryAlert";
import { GoalPlanCard } from "./GoalPlanCard";

export type EditableGoal = { id: string; title: string; targetMinor: number; savedMinor: number; deadline: string };

const AMOUNTS = [500, 1000, 2500, 5000];
const DEADLINES = [
  { label: "in 3 Monaten", months: 3 },
  { label: "in 6 Monaten", months: 6 },
  { label: "in 1 Jahr", months: 12 },
];

/** Minor units of what is typed, or 0 while it is not a valid amount. */
function minorOf(text: string) {
  try {
    return Number(parseEuroToMinor(text));
  } catch {
    return 0;
  }
}

const inputAmount = (minor: number) => (minor / 100).toFixed(2).replace(".", ",");

export function GoalDialog({ goal, onClose, onChanged }: {
  /** Null creates a new goal. */
  goal: EditableGoal | null;
  onClose: () => void;
  /** Called after anything was saved, so the page can load the new figures. */
  onChanged: () => void;
}) {
  const [title, setTitle] = useState(goal?.title ?? "");
  const [amount, setAmount] = useState(goal ? inputAmount(goal.targetMinor) : "");
  const [deadline, setDeadline] = useState(goal?.deadline ?? "");
  const [forStudents, setForStudents] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [confirmArchive, setConfirmArchive] = useState(false);
  const createKey = useRef<string | null>(null);

  const [money, setMoney] = useState<{ contributions: GoalContributionItem[]; incomes: OpenIncome[] } | null>(null);
  const [loadingMoney, setLoadingMoney] = useState(Boolean(goal));
  const [moneyError, setMoneyError] = useState("");
  const [incomeId, setIncomeId] = useState("");
  const [share, setShare] = useState("");
  const [allocating, setAllocating] = useState(false);
  const shareKey = useRef<string | null>(null);

  const goalId = goal?.id;
  const loadMoney = useCallback(async () => {
    if (!goalId) return;
    setLoadingMoney(true);
    try {
      const result = await getGoalMoney(goalId);
      if (!result.ok) throw new Error("load");
      setMoney({ contributions: result.contributions, incomes: result.incomes });
      setMoneyError("");
    } catch {
      setMoneyError("Die Beiträge konnten nicht geladen werden.");
    } finally {
      setLoadingMoney(false);
    }
  }, [goalId]);

  useEffect(() => {
    void Promise.resolve().then(loadMoney);
  }, [loadMoney]);

  const targetMinor = minorOf(amount);
  const savedMinor = money
    ? money.contributions.reduce((sum, item) => sum + (item.counts ? item.amountMinor : 0), 0)
    : goal?.savedMinor ?? 0;
  const plan = planGoal({ targetMinor, savedMinor, deadline, today: todayIso() });
  const income = money?.incomes.find((item) => item.id === incomeId);
  const shareMinor = income ? minorOf(share) : 0;
  const estimate = money
    ? estimateGoal({ contributions: money.contributions.filter((item) => item.counts), remainingMinor: plan.remainingMinor, today: todayIso(), deadline })
    : null;

  function chooseIncome(id: string) {
    setIncomeId(id);
    setMoneyError("");
    const chosen = money?.incomes.find((item) => item.id === id);
    if (!chosen) return;
    /* Suggest all of it, or only what the goal still needs. */
    const missing = Math.max(0, targetMinor - savedMinor);
    setShare(inputAmount(missing ? Math.min(chosen.openMinor, missing) : chosen.openMinor));
    shareKey.current = null;
  }

  async function allocate() {
    if (!goalId || !income || allocating) return;
    if (!shareMinor || shareMinor > income.openMinor) {
      setMoneyError(`Bitte einen Betrag bis ${formatEuro(income.openMinor)} eingeben.`);
      return;
    }
    setAllocating(true);
    setMoneyError("");
    shareKey.current ??= `contribution-${crypto.randomUUID()}`;
    try {
      const result = await createGoalContribution({ goalId, transactionId: income.id, allocatedAmount: share, idempotencyKey: shareKey.current });
      if (!result.success) {
        setMoneyError(result.error.message);
        return;
      }
      shareKey.current = null;
      setIncomeId("");
      setShare("");
      await loadMoney();
      onChanged();
    } catch {
      setMoneyError("Der Beitrag konnte nicht gespeichert werden.");
    } finally {
      setAllocating(false);
    }
  }

  async function takeBack(id: string) {
    if (allocating) return;
    setAllocating(true);
    setMoneyError("");
    try {
      const result = await removeGoalContribution(id);
      if (!result.ok) throw new Error("remove");
      await loadMoney();
      onChanged();
    } catch {
      setMoneyError("Der Beitrag konnte nicht entfernt werden.");
    } finally {
      setAllocating(false);
    }
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    if (!title.trim() || targetMinor <= 0 || !deadline) {
      setError("Bitte Name, Zielbetrag und Zieldatum vollständig ausfüllen.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      if (goal) {
        const result = await updateGoal({ goalId: goal.id, title: title.trim(), description: null, targetAmount: amount, deadline, reason: "Ziel im Ziel-Dialog aktualisiert" });
        if (!result.ok) throw new Error("update");
      } else {
        createKey.current ??= `goal-${crypto.randomUUID()}`;
        const result = await createGoal({ title: title.trim(), description: null, targetAmount: amount, deadline, visibility: forStudents ? "students" : "private", idempotencyKey: createKey.current });
        if (!result.success) throw new Error("create");
      }
      onChanged();
      onClose();
    } catch {
      setError(goal && targetMinor < savedMinor
        ? "Der Zielbetrag darf nicht kleiner sein als das, was schon zugeordnet ist."
        : "Das Ziel konnte nicht gespeichert werden.");
      setSaving(false);
    }
  }

  async function archive() {
    if (!goal || saving) return;
    if (!confirmArchive) {
      setConfirmArchive(true);
      return;
    }
    setSaving(true);
    try {
      const result = await archiveGoal({ goalId: goal.id, reason: "Ziel im Ziel-Dialog archiviert" });
      if (!result.ok) throw new Error("archive");
      onChanged();
      onClose();
    } catch {
      setError("Das Ziel konnte nicht archiviert werden.");
      setSaving(false);
    }
  }

  return (
    <Dialog dialogClassName="finance-dialog" label={goal ? "Ziel bearbeiten" : "Ziel hinzufügen"} size="lg" onClose={onClose}>
      <ModalHeader title={goal ? "Ziel bearbeiten" : "Neues Ziel"} closeDisabled={saving} />
      <form onSubmit={save} noValidate>
        <ModalBody className="ui-form">
          <GoalPlanCard title={title.trim()} targetMinor={targetMinor} savedMinor={savedMinor} pendingMinor={shareMinor} plan={plan} />
          {estimate ? (
            <p className="ui-hint">
              Schätzung: Bei bisherigem Tempo (rund {formatEuro(estimate.perWeekMinor)} pro Woche) wäre das Ziel etwa im {estimateMonth(estimate)} erreicht
              {estimate.beforeDeadline || !deadline ? "" : ", also nach der Frist"}. Grundlage: {estimate.count} zugeordnete Einnahmen seit dem {formatGermanDate(estimate.since)}.
            </p>
          ) : null}

          <Field label="Zielname">
            <input className="ui-input" placeholder="z. B. Abiball Location" maxLength={160} value={title} onChange={(event) => { setTitle(event.target.value); setError(""); }} />
          </Field>
          <div className="ui-field-grid ui-field-grid-top">
            <div className="ui-field">
              <label className="ui-field">
                <span className="ui-label">Zielbetrag</span>
                <span className="ui-input-wrap">
                  <input className="ui-input" inputMode="decimal" placeholder="0,00" value={amount} onChange={(event) => { setAmount(event.target.value); setError(""); }} />
                  <span className="ui-input-suffix" aria-hidden="true">€</span>
                </span>
              </label>
              <div className="ui-chips" role="group" aria-label="Zielbetrag vorschlagen">
                {AMOUNTS.map((value) => (
                  <button type="button" key={value} aria-pressed={targetMinor === value * 100} onClick={() => { setAmount(inputAmount(value * 100)); setError(""); }}>
                    {value.toLocaleString("de-DE")} €
                  </button>
                ))}
              </div>
            </div>
            <div className="ui-field">
              <label className="ui-field">
                <span className="ui-label">Zieldatum</span>
                <DateField value={deadline} onChange={(value) => { setDeadline(value); setError(""); }} />
              </label>
              <div className="ui-chips" role="group" aria-label="Zieldatum vorschlagen">
                {DEADLINES.map(({ label, months }) => {
                  const value = addMonths(todayIso(), months);
                  return <button type="button" key={label} aria-pressed={deadline === value} onClick={() => { setDeadline(value); setError(""); }}>{label}</button>;
                })}
              </div>
            </div>
          </div>

          {!goal ? (
            <div className="ui-field">
              <label className="ui-check">
                <input type="checkbox" checked={forStudents} onChange={(event) => setForStudents(event.target.checked)} />
                <span>Für Schülerinnen und Schüler sichtbar</span>
              </label>
              <p className="ui-hint">Sie sehen Name, Zielbetrag, Stand und Datum. Das lässt sich später nicht ändern.</p>
            </div>
          ) : null}

          {goal ? (
            <section className="ui-goal-money" aria-label="Geld zuordnen">
              <h3>Geld zuordnen</h3>
              {!money && loadingMoney && !moneyError ? <p className="ui-inline-loading" role="status"><span className="ui-spinner" aria-hidden="true" /> Einnahmen werden geladen.</p> : null}
              {money && money.incomes.length === 0 ? <p className="ui-muted">Keine Einnahme mehr frei. Erfasse zuerst eine Einnahme unter Transaktionen.</p> : null}
              {money && money.incomes.length > 0 ? (
                <>
                  <Field label="Aus welcher Einnahme?">
                    <Select
                      aria-label="Aus welcher Einnahme?"
                      value={incomeId}
                      onChange={chooseIncome}
                      placeholder="Einnahme wählen"
                      options={money.incomes.map((item) => ({ value: item.id, label: `${item.title} · ${formatGermanDate(item.date)} · ${formatEuro(item.openMinor)} frei` }))}
                    />
                  </Field>
                  {income ? (
                    <div className="ui-goal-allocate">
                      <span className="ui-input-wrap">
                        <input className="ui-input" inputMode="decimal" aria-label="Betrag für dieses Ziel" value={share} onChange={(event) => { setShare(event.target.value); setMoneyError(""); shareKey.current = null; }} />
                        <span className="ui-input-suffix" aria-hidden="true">€</span>
                      </span>
                      <Button onClick={allocate} disabled={allocating || !shareMinor} aria-busy={allocating}><Check aria-hidden="true" /> Zuordnen</Button>
                    </div>
                  ) : null}
                </>
              ) : null}
              {moneyError ? <GoalMoneyRetryAlert message={moneyError} loading={loadingMoney} onRetry={() => { void loadMoney(); }} /> : null}
              {money && money.contributions.length > 0 ? (
                <List>
                  {money.contributions.map((item) => (
                    <Row
                      key={item.id}
                      title={item.title}
                      subtitle={item.counts ? formatGermanDate(item.date) : "Zählt nicht mehr: Die Buchung wurde gelöscht oder korrigiert."}
                      trailing={<span className="ui-amount" data-struck={!item.counts || undefined}>{formatEuro(item.amountMinor)}</span>}
                      actions={<Button size="sm" variant="ghost" iconOnly onClick={() => takeBack(item.id)} disabled={allocating} aria-label={`Beitrag aus ${item.title} entfernen`}><Trash2 aria-hidden="true" /></Button>}
                    />
                  ))}
                </List>
              ) : null}
            </section>
          ) : null}

          <FormError message={error} />
        </ModalBody>
        <ModalFooter>
          {goal ? (
            <Button variant="danger" data-push="start" onClick={archive} onBlur={() => setConfirmArchive(false)} disabled={saving}>
              {confirmArchive ? "Wirklich archivieren?" : "Ziel archivieren"}
            </Button>
          ) : null}
          <ModalCancel disabled={saving} />
          <Button type="submit" variant="primary" disabled={saving} aria-busy={saving}>
            {saving ? "Wird gespeichert …" : goal ? "Änderungen speichern" : "Ziel anlegen"}
          </Button>
        </ModalFooter>
      </form>
    </Dialog>
  );
}

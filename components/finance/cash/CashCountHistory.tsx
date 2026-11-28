"use client";

import { useState } from "react";
import { ShieldCheck } from "lucide-react";
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  List,
  ModalBody,
  ModalCancel,
  ModalFooter,
  ModalHeader,
  SkeletonRows,
} from "@/components/kit";
import { Dialog } from "@/components/ui/dialog";
import { FormError } from "@/components/kit/form-error";
import type { CashCountConfirmationStatus, CashCountWithStatus } from "@/features/finance/actions/cash-counts";
import { formatEuro } from "@/lib/ledger/format";

type ConfirmationResult =
  | { ok: true; id: string }
  | { ok: false; error: string };

type CashCountHistoryProps = {
  counts: CashCountWithStatus[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onConfirm: (id: string, note: string) => Promise<ConfirmationResult>;
  onCountCash: () => void;
};

function formatCountDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value.slice(0, 10);
  const today = new Date();
  return date.toDateString() === today.toDateString()
    ? "Heute"
    : date.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
}

function formatMinorAmount(value: string) {
  return formatEuro(Number(value));
}

function statusLabel(status: CashCountConfirmationStatus, confirmerName: string | null) {
  if (status === "pending") return "Bestätigung ausstehend";
  if (status === "confirmed") return `Bestätigt von ${confirmerName ?? "Unbekannt"}`;
  if (status === "confirmed_by_exception") return "Bestätigt ohne zweite Person";
  return "Keine Bestätigung nötig";
}

function statusTone(status: CashCountConfirmationStatus) {
  if (status === "pending") return "warning" as const;
  if (status === "confirmed") return "success" as const;
  if (status === "confirmed_by_exception") return "warning" as const;
  return "neutral" as const;
}

function confirmationErrorMessage(error: string) {
  if (error === "FORBIDDEN") return "Du darfst diesen Kassensturz nicht bestätigen.";
  if (error === "FOUR_EYES_REQUIRED") return "Eine zweite prüfberechtigte Person muss diesen Kassensturz bestätigen.";
  if (error === "NOT_CONFIRMABLE") return "Dieser Kassensturz kann nicht bestätigt werden.";
  if (error === "CASH_COUNT_NOT_FOUND") return "Der Kassensturz wurde nicht gefunden.";
  if (error === "INVALID_INPUT") return "Die Prüfnotiz darf höchstens 500 Zeichen enthalten.";
  return "Die Bestätigung konnte nicht gespeichert werden. Bitte versuche es erneut.";
}

export function CashCountHistory({
  counts,
  loading,
  error,
  onRetry,
  onConfirm,
  onCountCash,
}: CashCountHistoryProps) {
  const [selectedCount, setSelectedCount] = useState<CashCountWithStatus | null>(null);
  const [confirmationNote, setConfirmationNote] = useState("");
  const [confirmationError, setConfirmationError] = useState("");
  const [saving, setSaving] = useState(false);

  function openConfirmation(count: CashCountWithStatus) {
    setSelectedCount(count);
    setConfirmationNote("");
    setConfirmationError("");
  }

  function closeConfirmation() {
    if (saving) return;
    setSelectedCount(null);
    setConfirmationNote("");
    setConfirmationError("");
  }

  async function submitConfirmation(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedCount || saving) return;
    setSaving(true);
    setConfirmationError("");
    try {
      const result = await onConfirm(selectedCount.id, confirmationNote.trim());
      if (!result.ok) {
        setConfirmationError(confirmationErrorMessage(result.error));
        return;
      }
      setSelectedCount(null);
      setConfirmationNote("");
    } catch {
      setConfirmationError("Die Bestätigung konnte nicht gespeichert werden. Bitte versuche es erneut.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Card title="Prüfprotokoll" count={counts.length || undefined} flush clip>
        {loading ? (
          <SkeletonRows rows={3} label="Kassenstürze werden geladen …" />
        ) : error ? (
          <div className="finance-cash-history-error">
            <Alert tone="danger" action={<Button size="sm" onClick={onRetry}>Erneut laden</Button>}>
              Das Prüfprotokoll konnte nicht geladen werden.
            </Alert>
          </div>
        ) : counts.length ? (
          <List className="finance-cash-count-list">
            {counts.map((count) => {
              const difference = Number(count.differenceMinor);
              const differenceText = `${difference > 0 ? "+" : ""}${formatMinorAmount(count.differenceMinor)}`;
              return (
                <div className="finance-cash-count-row" key={count.id}>
                  <div className="finance-cash-count-main">
                    <div className="finance-cash-count-heading">
                      <strong>{count.walletName ?? "Kasse"}</strong>
                      <Badge tone={statusTone(count.status)}>{statusLabel(count.status, count.confirmerName)}</Badge>
                    </div>
                    <p className="finance-cash-count-meta">
                      {formatCountDate(count.createdAt)} · Gezählt von {count.counterName}
                    </p>
                    {count.note ? <p className="finance-cash-count-note">Notiz: {count.note}</p> : null}
                    {count.confirmationNote ? <p className="finance-cash-count-note">Prüfnotiz: {count.confirmationNote}</p> : null}
                    {count.status === "pending" && count.isCounter && !count.canConfirm ? (
                      <p className="finance-cash-waiting">Wartet auf eine zweite Person</p>
                    ) : null}
                    {count.status === "pending" && count.isCounter && count.canConfirm ? (
                      <p className="finance-cash-waiting">Du bist die einzige prüfberechtigte Person. Diese Bestätigung wird als Ausnahme protokolliert.</p>
                    ) : null}
                  </div>
                  <div className="finance-cash-count-values">
                    <span><span>Gezählt</span><strong>{formatMinorAmount(count.countedAmountMinor)}</strong></span>
                    <span><span>Differenz</span><strong data-tone={difference === 0 ? "success" : "warning"}>{differenceText}</strong></span>
                    {count.status === "pending" && count.canConfirm ? (
                      <Button size="sm" variant="secondary" onClick={() => openConfirmation(count)}>
                        Bestätigen
                      </Button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </List>
        ) : (
          <EmptyState
            icon={<ShieldCheck />}
            title="Noch keine Prüfung"
            description="Jede Zählung wird hier mit Datum, Person und Bestätigungsstatus festgehalten."
            action={<Button onClick={onCountCash}>Kasse zählen</Button>}
          />
        )}
      </Card>

      {selectedCount ? (
        <Dialog label="Kassensturz bestätigen" size="sm" onClose={closeConfirmation}>
          <ModalHeader
            title="Kassensturz bestätigen"
            description={`${selectedCount.walletName ?? "Kasse"} · Gezählt von ${selectedCount.counterName}`}
            closeDisabled={saving}
          />
          <form onSubmit={submitConfirmation} noValidate>
            <ModalBody className="ui-form">
              <Field label="Prüfnotiz (optional)" hint="Die Notiz wird im Prüfprotokoll gespeichert.">
                <textarea
                  className="ui-input"
                  name="confirmationNote"
                  rows={3}
                  maxLength={500}
                  value={confirmationNote}
                  onChange={(event) => setConfirmationNote(event.target.value)}
                  aria-invalid={Boolean(confirmationError) || undefined}
                />
              </Field>
              <FormError message={confirmationError} />
            </ModalBody>
            <ModalFooter>
              <ModalCancel disabled={saving} />
              <Button type="submit" variant="primary" disabled={saving} aria-busy={saving}>
                {saving ? "Wird bestätigt …" : "Bestätigen"}
              </Button>
            </ModalFooter>
          </form>
        </Dialog>
      ) : null}
    </>
  );
}

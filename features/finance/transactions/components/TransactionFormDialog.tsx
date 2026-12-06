"use client";

import { useRef, useState, type MutableRefObject } from "react";
import { Alert, Button, Field, ModalBody, ModalCancel, ModalFooter, ModalHeader, Select, Tabs } from "@/components/kit";
import { ReceiptPicker } from "@/components/receipts/ReceiptPicker";
import { Dialog } from "@/components/ui/dialog";
import { correctTransactionFromUi } from "@/features/finance/actions/corrections";
import { createManualTransactionFromUi } from "@/features/finance/actions/manual-ui";
import { uploadReceipt } from "@/features/receipts/actions/receipts";
import { EXPENSE_CATEGORIES, isExpenseCategory, type BookingDraft, type BookingType } from "../ledger";

export type FormTarget =
  | { kind: "create"; draft: BookingDraft; copiedFrom?: string }
  | { kind: "edit"; id: string; draft: BookingDraft };

export type SaveNotice = { tone: "success" | "warning"; text: string; walletId?: string };

const CREATE_ERRORS: Record<string, string> = {
  INVALID_AMOUNT: "Der Betrag ist ungültig. Beispiel: 12,50.",
  ACCOUNT_SETUP_INCOMPLETE: "Das lässt sich gerade nicht buchen: Der laufende Zeitraum ist nicht offen, oder Kasse oder Kategorie fehlt.",
};

/** Creates a booking (empty or copied from another) or records a correction. Nothing is saved before submit. */
export function TransactionFormDialog({ target, wallets, mayAttach, keyRef, onClose, onSaved }: {
  target: FormTarget;
  wallets: ReadonlyArray<{ id: string; name: string }>;
  mayAttach: boolean;
  /** Survives a retry after an unanswered save, so the same booking is not written twice. */
  keyRef: MutableRefObject<string | null>;
  onClose: () => void;
  onSaved: (notice: SaveNotice) => void;
}) {
  const editing = target.kind === "edit";
  const [type, setType] = useState<BookingType>(target.draft.type);
  const [amount, setAmount] = useState(target.draft.amount);
  const [title, setTitle] = useState(target.draft.title);
  const [category, setCategory] = useState(target.draft.category);
  const categories: string[] = isExpenseCategory(target.draft.category) ? [...EXPENSE_CATEGORIES] : [target.draft.category, ...EXPENSE_CATEGORIES];
  const [walletId, setWalletId] = useState(target.draft.walletId);
  const [reason, setReason] = useState("");
  const [receipt, setReceipt] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(false);
  const heading = editing ? "Transaktion bearbeiten" : "Transaktion erfassen";
  const description = editing
    ? "Die Änderung wird als Korrektur im Kassenbuch festgehalten."
    : target.copiedFrom
      ? `Kopie von „${target.copiedFrom}“ mit heutigem Datum. Gespeichert wird erst mit „Hinzufügen“.`
      : undefined;

  async function attachTo(transactionId: string) {
    if (!receipt) return "";
    const data = new FormData();
    data.set("file", receipt);
    data.set("transactionId", transactionId);
    try {
      const result = await uploadReceipt(data);
      return result.success ? "" : result.error.message;
    } catch {
      return "Der Beleg konnte nicht hochgeladen werden.";
    }
  }

  async function submit() {
    if (inFlight.current) return;
    const value = Number(amount.replace(",", "."));
    if (!title.trim() || !amount.trim() || !Number.isFinite(value) || (!editing && !walletId) || (editing && !reason.trim())) {
      setError(editing ? "Bitte Bezeichnung, Betrag und Korrekturgrund ausfüllen." : "Bitte Kasse, Bezeichnung und Betrag vollständig ausfüllen.");
      return;
    }
    inFlight.current = true;
    setSaving(true);
    setError("");
    keyRef.current ??= `ui-${crypto.randomUUID()}`;
    const input = {
      title: title.trim(),
      amount,
      direction: type === "Einnahme" ? "income" as const : "expense" as const,
      /* Income is always booked as sales. */
      categoryName: type === "Einnahme" ? "Verkäufe" : category,
      idempotencyKey: keyRef.current,
    };
    try {
      if (target.kind === "edit") {
        const result = await correctTransactionFromUi({ ...input, transactionId: target.id, reason });
        if (!result.success) return setError(result.error.message);
        keyRef.current = null;
        onSaved({ tone: "success", text: "Die Korrektur ist gespeichert." });
        return;
      }
      const result = await createManualTransactionFromUi({ ...input, walletId });
      if (!result.ok) return setError(CREATE_ERRORS[result.error] ?? "Die Transaktion konnte nicht gespeichert werden.");
      keyRef.current = null;
      /* The booking exists now. A failed upload must not lead to booking it again. */
      const uploadProblem = await attachTo(result.id);
      onSaved(uploadProblem
        ? { tone: "warning", walletId, text: `„${input.title}“ ist gebucht, der Beleg fehlt noch: ${uploadProblem} Hänge ihn an der Buchung erneut an.` }
        : { tone: "success", walletId, text: receipt ? `„${input.title}“ ist mit Beleg gebucht.` : `„${input.title}“ ist gebucht.` });
    } catch {
      setError("Das Speichern wurde nicht bestätigt. Prüfe die Liste, bevor du es erneut versuchst.");
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  return (
    <Dialog dialogClassName="finance-dialog" label={heading} onClose={() => { if (!saving) onClose(); }}>
      <ModalHeader title={heading} description={description} closeDisabled={saving} />
      <form onSubmit={(event) => { event.preventDefault(); void submit(); }} noValidate>
        <ModalBody className="ui-form">
          {target.kind === "create" && target.draft.note ? <Alert tone="warning">{target.draft.note}</Alert> : null}
          <Tabs label="Typ" value={type} onChange={setType} items={[{ value: "Einnahme", label: "Einnahme" }, { value: "Ausgabe", label: "Ausgabe" }]} />
          <Field label="Betrag">
            <span className="ui-input-wrap">
              <input className="ui-input" data-size="xl" inputMode="decimal" placeholder="0,00" value={amount} onChange={(event) => setAmount(event.target.value)} />
              <span className="ui-input-suffix" aria-hidden="true">€</span>
            </span>
          </Field>
          <Field label="Bezeichnung">
            <input className="ui-input" placeholder="z. B. Sponsoring Schule" maxLength={200} value={title} onChange={(event) => setTitle(event.target.value)} />
          </Field>
          <div className="ui-field-grid">
            <Field label="Kasse" span={type === "Einnahme" ? 2 : undefined} hint={editing ? "Die Kasse einer gebuchten Transaktion kann nicht geändert werden." : undefined}>
              <Select aria-label="Kasse" value={walletId} disabled={editing} onChange={setWalletId} options={wallets.map((wallet) => ({ value: wallet.id, label: wallet.name }))} />
            </Field>
            {type === "Ausgabe" ? (
              <Field label="Kategorie">
                <Select aria-label="Kategorie" value={category} onChange={setCategory} options={categories.map((value) => ({ value, label: value }))} />
              </Field>
            ) : null}
          </div>
          {editing ? (
            <Field label="Grund der Korrektur">
              <textarea className="ui-input" rows={3} placeholder="z. B. Betrag auf dem Beleg war falsch" value={reason} onChange={(event) => setReason(event.target.value)} />
            </Field>
          ) : mayAttach ? (
            <div className="ui-field" role="group" aria-label="Beleg (optional)">
              <span className="ui-label">Beleg (optional)</span>
              <ReceiptPicker file={receipt} onChange={setReceipt} disabled={saving} />
            </div>
          ) : null}
          {error ? <Alert tone="danger">{error}</Alert> : null}
        </ModalBody>
        <ModalFooter>
          <ModalCancel disabled={saving} />
          <Button type="submit" variant="primary" disabled={saving} aria-busy={saving}>
            {saving ? "Wird gespeichert …" : editing ? "Korrektur speichern" : "Hinzufügen"}
          </Button>
        </ModalFooter>
      </form>
    </Dialog>
  );
}

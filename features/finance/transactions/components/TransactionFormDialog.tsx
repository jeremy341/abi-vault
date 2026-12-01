"use client";

import { useEffect, useRef, useState, type MutableRefObject } from "react";
import { Alert, Button, DateField, Field, ModalBody, ModalCancel, ModalFooter, ModalHeader, Select, Tabs } from "@/components/kit";
import { ReceiptPicker } from "@/components/receipts/ReceiptPicker";
import { Dialog } from "@/components/ui/dialog";
import { correctTransactionFromUi } from "@/features/finance/actions/corrections";
import { createManualTransactionFromUi } from "@/features/finance/actions/manual-ui";
import { getTransactionPageForCurrentOrganization } from "@/features/finance/actions/queries";
import { berlinBookingDate } from "@/features/finance/manual/booking-draft";
import { uploadReceipt } from "@/features/receipts/actions/receipts";
import { parseEuroToMinor } from "@/lib/finance/money";
import { formatEuro } from "@/lib/ledger/format";
import { EXPENSE_CATEGORIES, isExpenseCategory, type BookingDraft, type BookingType } from "../ledger";
import { doubleEntryStart, findDoubleEntry, normalizeTitle, quickBookings, type QuickBooking, type RecentBooking } from "../recent";

export type FormTarget =
  | { kind: "create"; draft: BookingDraft; copiedFrom?: string; copiedFromId?: string }
  | { kind: "edit"; id: string; draft: BookingDraft };

export type SaveNotice = { tone: "success" | "warning"; text: string; walletId?: string };

const CREATE_ERRORS: Record<string, string> = {
  INVALID_INPUT: "Bitte die Angaben zur Buchung prüfen.",
  INVALID_AMOUNT: "Der Betrag ist ungültig. Beispiel: 12,50.",
  PERIOD_NOT_OPEN: "Der Monat für dieses Buchungsdatum ist gesperrt.",
  PERIOD_NOT_FOUND: "Für diesen Monat ist keine Buchungsperiode eingerichtet.",
  ACCOUNT_SETUP_INCOMPLETE: "Das lässt sich gerade nicht buchen: Der laufende Zeitraum ist nicht offen, oder Kasse oder Kategorie fehlt.",
};

/** Who and what a booking is, to compare it with the ones typed in. `null` while the amount is not readable. */
function entrySignature(type: BookingType, title: string, amount: string) {
  try {
    return `${type}|${normalizeTitle(title)}|${parseEuroToMinor(amount)}`;
  } catch {
    return null;
  }
}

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
  /* The book date follows Berlin's calendar, like the rest of the ledger. */
  const [bookedAt, setBookedAt] = useState(() => berlinBookingDate());
  const [receipt, setReceipt] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [quick, setQuick] = useState<QuickBooking[]>([]);
  const [quickChosen, setQuickChosen] = useState("");
  const [draftNote, setDraftNote] = useState(target.kind === "create" ? target.draft.note : null);
  const [checking, setChecking] = useState(false);
  const [doubled, setDoubled] = useState<{ signature: string; booking: RecentBooking } | null>(null);
  const inFlight = useRef(false);
  const warning = useRef<HTMLDivElement>(null);
  const warned = !editing && doubled && doubled.signature === entrySignature(type, title, amount) ? doubled : null;
  const suggestQuick = target.kind === "create" && !target.copiedFrom && !target.draft.title;
  const heading = editing ? "Buchung bearbeiten" : "Buchung erfassen";
  const description = editing
    ? "Die Änderung wird als Korrektur im Kassenbuch festgehalten."
    : target.copiedFrom
      ? `Kopie von „${target.copiedFrom}“ mit heutigem Datum. Gespeichert wird erst mit „Hinzufügen“.`
      : "Eine Einnahme oder Ausgabe im Kassenbuch festhalten. Es wird kein Geld überwiesen.";

  /* Earlier bookings, so the committee can repeat one with a tap. Missing suggestions are no problem. */
  useEffect(() => {
    if (!suggestQuick) return;
    let active = true;
    getTransactionPageForCurrentOrganization({ page: 1, pageSize: 60 })
      .then((result) => { if (active && result.ok) setQuick(quickBookings(result.items, wallets)); })
      .catch(() => {});
    return () => { active = false; };
    // The registers only decide which suggestions are copyable; they do not change while the form is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [suggestQuick]);

  useEffect(() => {
    if (doubled) warning.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [doubled]);

  function applyQuick(item: QuickBooking) {
    setType(item.draft.type);
    setAmount(item.draft.amount);
    setTitle(item.draft.title);
    setCategory(item.draft.category);
    setWalletId(item.draft.walletId);
    setDraftNote(item.draft.note);
    setQuickChosen(item.sourceId);
    setError("");
  }

  /** Looks for the same booking in the last days. A failed look-up must never block saving. */
  async function lookUpDoubleEntry(signature: string) {
    const [kind, , minor] = signature.split("|");
    const today = new Date().toISOString().slice(0, 10);
    try {
      const result = await getTransactionPageForCurrentOrganization({
        page: 1,
        pageSize: 100,
        direction: kind === "Einnahme" ? "Einnahmen" : "Ausgaben",
        startDate: doubleEntryStart(today),
      });
      if (!result.ok) return null;
      return findDoubleEntry(
        { type: kind === "Einnahme" ? "income" : "expense", amountMinor: BigInt(minor), title },
        result.items,
        today,
        target.kind === "create" ? target.copiedFromId : undefined,
      );
    } catch {
      return null;
    }
  }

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
    if (!editing && !bookedAt) {
      setError("Bitte ein gültiges Buchungsdatum eingeben.");
      return;
    }
    const signature = editing ? null : entrySignature(type, title, amount);
    if (signature && doubled?.signature !== signature) {
      inFlight.current = true;
      setChecking(true);
      const match = await lookUpDoubleEntry(signature);
      inFlight.current = false;
      setChecking(false);
      if (match) {
        setDoubled({ signature, booking: match });
        return;
      }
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
      const result = await createManualTransactionFromUi({ ...input, walletId, bookedAt });
      if (!result.ok) return setError(CREATE_ERRORS[result.error] ?? "Die Buchung konnte nicht gespeichert werden.");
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
          {quick.length ? (
            <div className="ui-field" role="group" aria-label="Wie letztes Mal">
              <span className="ui-label">Wie letztes Mal</span>
              <div className="booking-quick">
                {quick.map((item) => (
                  <button key={item.sourceId} type="button" aria-pressed={quickChosen === item.sourceId} onClick={() => applyQuick(item)} disabled={saving}>
                    <span>{item.title}</span>
                    <small data-tone={item.type === "income" ? "in" : undefined}>{formatEuro(item.type === "income" ? item.amountMinor : `-${item.amountMinor}`, { sign: "always" })}</small>
                  </button>
                ))}
              </div>
              <span className="ui-hint">Tippe auf eine frühere Buchung, um sie zu übernehmen. Gespeichert wird erst mit „Hinzufügen“.</span>
            </div>
          ) : null}
          {draftNote ? <Alert tone="warning">{draftNote}</Alert> : null}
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
            <Field label="Kasse" span={type === "Einnahme" ? 2 : undefined} hint={editing ? "Die Kasse einer Buchung kann nicht mehr geändert werden." : undefined}>
              <Select aria-label="Kasse" value={walletId} disabled={editing} onChange={setWalletId} options={wallets.map((wallet) => ({ value: wallet.id, label: wallet.name }))} />
            </Field>
            {type === "Ausgabe" ? (
              <Field label="Kategorie">
                <Select aria-label="Kategorie" value={category} onChange={setCategory} options={categories.map((value) => ({ value, label: value }))} />
              </Field>
            ) : null}
          </div>
          {!editing ? (
            <Field label="Buchungsdatum"><DateField aria-label="Buchungsdatum" value={bookedAt} onChange={setBookedAt} /></Field>
          ) : null}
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
          {warned ? (
            <div ref={warning}>
              <Alert tone="warning">
                Diese Buchung gibt es schon: „{warned.booking.title}“, {formatEuro(warned.booking.amountMinor, { sign: "always" })}, vom {warned.booking.date.slice(0, 10).split("-").reverse().join(".")}. Wenn sie wirklich noch einmal vorkommt, speichere sie trotzdem.
              </Alert>
            </div>
          ) : null}
          {error ? <Alert tone="danger">{error}</Alert> : null}
        </ModalBody>
        <ModalFooter>
          <ModalCancel disabled={saving || checking} />
          <Button type="submit" variant="primary" disabled={saving || checking} aria-busy={saving || checking}>
            {saving ? "Wird gespeichert …" : checking ? "Wird geprüft …" : editing ? "Korrektur speichern" : warned ? "Trotzdem hinzufügen" : "Hinzufügen"}
          </Button>
        </ModalFooter>
      </form>
    </Dialog>
  );
}

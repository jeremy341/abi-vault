"use client";

import { useState, type FormEvent } from "react";
import { Alert, Button, ButtonLink, DateField, Facts, Field, FormError, ModalBody, ModalCancel, ModalFooter, ModalHeader, Select } from "@/components/kit";
import { ReceiptPicker } from "@/components/receipts/ReceiptPicker";
import { Dialog } from "@/components/ui/dialog";
import { acceptBankSuggestion } from "@/features/accounts/actions/bank-data";
import { uploadReceipt } from "@/features/receipts/actions/receipts";
import { bankErrorText, bankMoney, type BankSnapshot, type BankSuggestion } from "./bank-types";

/** Turns a bank entry into a booking, with its receipt in the same step. */
export function AcceptSuggestionDialog({ suggestion, snapshot, duplicate, onClose, onAccepted }: {
  suggestion: BankSuggestion;
  snapshot: Pick<BankSnapshot, "accounts" | "wallets" | "categories">;
  /** The title of a booking that looks like the same money. */
  duplicate?: string | null;
  onClose: () => void;
  /** The booking exists. `warning` is set when only the receipt did not make it. */
  onAccepted: (warning: string | null) => void;
}) {
  const kind = suggestion.amount_minor > 0 ? "income" : "expense";
  const categories = snapshot.categories.filter((category) => category.kind === kind);
  const usual = snapshot.accounts.find((account) => account.id === suggestion.bank_account_id)?.last_wallet_id;
  /* The title stays empty on purpose: it is public, and the bank text can hold names. */
  const [title, setTitle] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [walletId, setWalletId] = useState(() => (snapshot.wallets.some((wallet) => wallet.id === usual) ? usual! : ""));
  const [bookedAt, setBookedAt] = useState(suggestion.booked_at);
  const [receipt, setReceipt] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const ready = Boolean(title.trim() && categoryId && walletId && bookedAt);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!ready || saving) return;
    setSaving(true);
    setError("");
    let bookingId: string;
    try {
      const result = await acceptBankSuggestion({ transactionId: suggestion.id, title: title.trim(), categoryId, walletId, bookedAt });
      if (!result.ok) throw new Error(result.error);
      bookingId = result.bookingId;
    } catch (caught) {
      setError(bankErrorText(caught, "ACCEPT_FAILED"));
      setSaving(false);
      return;
    }

    let warning: string | null = null;
    if (receipt) {
      const data = new FormData();
      data.set("file", receipt);
      data.set("transactionId", bookingId);
      const uploaded = await uploadReceipt(data).catch(() => null);
      if (!uploaded?.success) warning = "Die Buchung ist gespeichert, aber der Beleg wurde nicht hochgeladen. Füge ihn bei der Transaktion hinzu.";
    }
    onAccepted(warning);
  }

  return (
    <Dialog label="Bankumsatz buchen" onClose={() => { if (!saving) onClose(); }}>
      <ModalHeader title={kind === "income" ? "Als Einnahme buchen" : "Als Ausgabe buchen"} description="Du wirst als Verfasser der Buchung gespeichert." closeDisabled={saving} />
      <form onSubmit={submit} noValidate>
        <ModalBody className="ui-form">
          {duplicate ? <Alert tone="warning">Schon gebucht? „{duplicate}“ hat denselben Betrag und fast dasselbe Datum.</Alert> : null}
          <Facts stacked items={[
            { label: "Betrag", value: bankMoney(Math.abs(suggestion.amount_minor), suggestion.currency) },
            ...(suggestion.counterparty ? [{ label: "Gegenseite", value: suggestion.counterparty }] : []),
            { label: "Verwendungszweck", value: suggestion.description },
          ]} />
          <Field label="Titel" hint="Auch Schüler sehen den Titel. Schreibe keine privaten Namen hinein.">
            <input className="ui-input" value={title} maxLength={200} onChange={(event) => setTitle(event.target.value)} placeholder={kind === "income" ? "z. B. Beitrag Abiball" : "z. B. Deko Abiball"} />
          </Field>
          {categories.length ? (
            <Field label="Kategorie">
              <Select aria-label="Kategorie" value={categoryId} onChange={setCategoryId} options={categories.map((category) => ({ value: category.id, label: category.name }))} />
            </Field>
          ) : (
            <Alert tone="warning">Keine passende Kategorie verfügbar. Bitte wende dich an die Verwaltung.</Alert>
          )}
          {snapshot.wallets.length ? (
            <Field label="Kasse" hint="Nimm eine eigene Kasse für das Bankkonto, z. B. „Klassenkonto“. Sonst stimmt der Kassensturz der Bargeldkasse nicht mehr.">
              <Select aria-label="Kasse" value={walletId} onChange={setWalletId} options={snapshot.wallets.map((wallet) => ({ value: wallet.id, label: wallet.name }))} />
            </Field>
          ) : (
            <Alert tone="warning">Keine Kasse verfügbar. Lege zuerst eine Kasse an.</Alert>
          )}
          <div><ButtonLink size="sm" variant="ghost" href="/dashboard/funds">Neue Kasse anlegen</ButtonLink></div>
          <Field label="Buchungsdatum">
            <DateField value={bookedAt} onChange={setBookedAt} />
          </Field>
          <div className="ui-field">
            <span className="ui-label">Beleg (freiwillig)</span>
            <ReceiptPicker file={receipt} onChange={setReceipt} disabled={saving} />
          </div>
          <FormError message={error} />
        </ModalBody>
        <ModalFooter>
          <ModalCancel disabled={saving} />
          <Button type="submit" variant="primary" disabled={!ready || saving} aria-busy={saving}>
            {saving ? "Wird gespeichert …" : "Buchung speichern"}
          </Button>
        </ModalFooter>
      </form>
    </Dialog>
  );
}

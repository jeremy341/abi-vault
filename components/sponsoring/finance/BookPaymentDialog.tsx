"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Alert, Button, DateField, Field, FormError, ModalBody, ModalCancel, ModalFooter, ModalHeader, Select } from "@/components/kit";
import { Dialog } from "@/components/ui/dialog";
import { bookSponsorPayment, listBookingOptions } from "@/features/sponsoring/actions/ledger";
import type { SponsorCompany } from "@/features/sponsoring/actions/sponsoring";
import { minorFromText, textFromMinor } from "@/components/sponsoring/shared";
import { berlinDay } from "@/features/sponsoring/berlin";

type BookingOptions = {
  wallets: { id: string; name: string }[];
  categories: { id: string; name: string }[];
};

const ERRORS: Record<string, string> = {
  FORBIDDEN: "Dafür fehlt dir der Finanzzugriff.",
  INVALID_INPUT: "Bitte prüfe Betrag, Datum, Kasse und Kategorie.",
  COMPANY_NOT_FOUND: "Diese Firma ist nicht mehr verfügbar. Lade Sponsoring neu.",
  COMPANY_NOT_PAID: "Die Firma ist nicht als bezahlt markiert. Lade Sponsoring neu.",
  PLEDGE_AMOUNT_MISSING: "Der zugesagte Betrag fehlt. Ergänze ihn zuerst.",
  ALREADY_BOOKED: "Diese Zahlung wurde bereits in Finanzen gebucht.",
  BOOKING_NOT_ACTIVE: "Eine frühere Buchung ist nicht mehr aktiv. Bitte prüfe Finanzen.",
  WALLET_NOT_FOUND: "Die gewählte Kasse ist nicht mehr aktiv. Lade die Optionen erneut.",
  CATEGORY_NOT_FOUND: "Die gewählte Einnahmekategorie ist nicht mehr verfügbar. Lade die Optionen erneut.",
  PERIOD_NOT_FOUND: "Für dieses Datum gibt es keinen Buchungszeitraum.",
  PERIOD_NOT_OPEN: "Der Buchungszeitraum für dieses Datum ist gesperrt.",
  BOOKING_LINK_FAILED: "Die Buchung ist gespeichert, aber noch nicht mit dieser Firma verknüpft. Du kannst es erneut versuchen; es wird keine zweite Buchung angelegt.",
  BOOKING_FAILED: "Die Zahlung konnte nicht gebucht werden. Bitte versuche es erneut.",
  OPTIONS_UNAVAILABLE: "Kassen und Kategorien konnten nicht geladen werden.",
};

export function BookPaymentDialog({ company, onClose, onBooked }: {
  company: SponsorCompany;
  onClose: () => void;
  onBooked: () => void;
}) {
  const [amount, setAmount] = useState(textFromMinor(company.pledgedMinor));
  const [bookedAt, setBookedAt] = useState(berlinDay());
  const [walletId, setWalletId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [options, setOptions] = useState<BookingOptions | null>(null);
  const [optionsLoading, setOptionsLoading] = useState(true);
  const [optionsError, setOptionsError] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const submitting = useRef(false);
  const [optionsRound, setOptionsRound] = useState(0);

  useEffect(() => {
    let active = true;
    async function loadOptions() {
      const result = await listBookingOptions().catch(() => null);
      if (!active) return;
      setOptionsLoading(false);
      if (!result?.ok) {
        setOptionsError(ERRORS[result?.error ?? ""] ?? ERRORS.OPTIONS_UNAVAILABLE);
        return;
      }

      setOptions({ wallets: result.wallets, categories: result.categories });
      const sponsoringCategory = result.categories.find((category) => category.name.trim().toLocaleLowerCase("de-DE") === "sponsoring");
      setCategoryId((current) => current || sponsoringCategory?.id || "");
    }
    void loadOptions();
    return () => { active = false; };
  }, [optionsRound]);

  function retryOptions() {
    setOptionsLoading(true);
    setOptionsError("");
    setError("");
    setOptionsRound((round) => round + 1);
  }

  const amountMinor = minorFromText(amount);
  const validAmount = amountMinor !== null && amountMinor !== undefined && Number.isSafeInteger(amountMinor) && amountMinor > 0;
  const canSubmit = validAmount && Boolean(bookedAt && walletId && categoryId && options?.wallets.length && options.categories.length);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (submitting.current || saving) return;
    if (!validAmount) { setError("Der Betrag muss größer als 0 sein. Beträge schreibst du so: 250 oder 250,50."); return; }
    if (!bookedAt) { setError("Wähle das Buchungsdatum."); return; }
    if (!walletId) { setError("Wähle die Kasse."); return; }
    if (!categoryId) { setError("Wähle die Einnahmekategorie."); return; }

    submitting.current = true;
    setSaving(true);
    setError("");
    const result = await bookSponsorPayment({ companyId: company.id, amount, bookedAt, walletId, categoryId }).catch(() => null);
    setSaving(false);
    submitting.current = false;
    if (!result?.ok) {
      setError(ERRORS[result?.error ?? ""] ?? ERRORS.BOOKING_FAILED);
      return;
    }
    onBooked();
  }

  const noWallets = Boolean(options && options.wallets.length === 0);
  const noCategories = Boolean(options && options.categories.length === 0);

  return (
    <Dialog dialogClassName="sponsor-dialog" label="Zahlung in Finanzen buchen" size="md" onClose={() => { if (!saving) onClose(); }}>
      <ModalHeader title="Zahlung buchen" description={company.name} closeDisabled={saving} />
      <form onSubmit={submit} noValidate>
        <ModalBody className="ui-form sponsoring-finance-dialog-body">
          <Field label="Betrag" hint="Der zugesagte Betrag ist vorausgefüllt. Du kannst den tatsächlich erhaltenen Betrag eintragen.">
            <span className="ui-input-wrap">
              <input className="ui-input" inputMode="decimal" placeholder="0,00" value={amount} onChange={(event) => { setAmount(event.target.value); setError(""); }} aria-invalid={amount.trim() && !validAmount ? true : undefined} />
              <span className="ui-input-suffix" aria-hidden="true">€</span>
            </span>
          </Field>
          <Field label="Buchungsdatum">
            <DateField value={bookedAt} onChange={(value) => { setBookedAt(value); setError(""); }} />
          </Field>

          {optionsLoading ? <p className="sponsoring-finance-loading" role="status">Kassen und Kategorien werden geladen …</p> : null}
          {optionsError ? (
            <Alert tone="danger" action={<Button size="sm" onClick={retryOptions}>Erneut laden</Button>}>
              {optionsError}
            </Alert>
          ) : null}
          {options && !optionsError && (noWallets || noCategories) ? (
            <Alert tone="warning">
              {[
                noWallets ? "Es gibt keine aktive Kasse." : "",
                noCategories ? "Es gibt keine aktive Einnahmekategorie." : "",
              ].filter(Boolean).join(" ")}
            </Alert>
          ) : null}
          {options && !optionsError && !noWallets && !noCategories ? (
            <>
              <Field label="Kasse">
                <Select value={walletId} onChange={(value) => { setWalletId(value); setError(""); }} options={options.wallets.map(({ id, name }) => ({ value: id, label: name }))} />
              </Field>
              <Field label="Einnahmekategorie">
                <Select value={categoryId} onChange={(value) => { setCategoryId(value); setError(""); }} options={options.categories.map(({ id, name }) => ({ value: id, label: name }))} />
              </Field>
            </>
          ) : null}
          <FormError message={error} />
        </ModalBody>
        <ModalFooter>
          <ModalCancel disabled={saving} />
          <Button type="submit" variant="primary" disabled={!canSubmit || optionsLoading || Boolean(optionsError) || saving} aria-busy={saving}>
            {saving ? "Wird gebucht …" : "Buchung speichern"}
          </Button>
        </ModalFooter>
      </form>
    </Dialog>
  );
}

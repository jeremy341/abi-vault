"use client";

import { useState, type FormEvent } from "react";
import { Button, Field, FormError, ModalBody, ModalCancel, ModalFooter, ModalHeader } from "@/components/kit";
import { Dialog } from "@/components/ui/dialog";
import { savePackage, type SponsorPackage } from "@/features/sponsoring/actions/packages";
import { minorFromText, textFromMinor } from "../shared";

const ERRORS: Record<string, string> = {
  FORBIDDEN: "Dafür fehlt dir die Berechtigung.",
  INVALID_PACKAGE: "Bitte prüfe Name, Betrag und Leistungen.",
  PACKAGE_NOT_FOUND: "Das Paket ist nicht mehr verfügbar.",
};

export function PackageDialog({ packageItem, onClose, onSaved }: {
  packageItem: SponsorPackage | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(packageItem?.name ?? "");
  const [amount, setAmount] = useState(packageItem ? textFromMinor(packageItem.amountMinor) : "");
  const [benefits, setBenefits] = useState(packageItem?.benefits ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function save(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    const amountMinor = minorFromText(amount);
    if (!name.trim()) { setError("Gib dem Paket einen Namen."); return; }
    if (amountMinor === undefined || amountMinor === null) { setError("Gib einen gültigen Betrag ein, zum Beispiel 250 oder 250,50."); return; }
    if (benefits.length > 1000) { setError("Die Leistungen dürfen höchstens 1.000 Zeichen umfassen."); return; }

    setSaving(true);
    setError("");
    const result = await savePackage({
      ...(packageItem ? { id: packageItem.id } : {}),
      name,
      amountMinor,
      benefits,
    }).catch(() => null);
    setSaving(false);
    if (!result?.ok) {
      setError(ERRORS[result?.error ?? ""] ?? "Das Paket konnte nicht gespeichert werden.");
      return;
    }
    onSaved();
    onClose();
  }

  return (
    <Dialog dialogClassName="sponsor-dialog" label={packageItem ? "Paket bearbeiten" : "Paket anlegen"} size="md" onClose={onClose}>
      <ModalHeader title={packageItem ? "Paket bearbeiten" : "Neues Paket"} closeDisabled={saving} />
      <form onSubmit={save} noValidate>
        <ModalBody className="ui-form">
          <Field label="Name">
            <input className="ui-input" maxLength={80} value={name} onChange={(event) => { setName(event.target.value); setError(""); }} />
          </Field>
          <Field label="Betrag" hint="Der Betrag wird in Euro angegeben.">
            <span className="ui-input-wrap">
              <input className="ui-input" inputMode="decimal" placeholder="250,00" value={amount} onChange={(event) => { setAmount(event.target.value); setError(""); }} />
              <span className="ui-input-suffix" aria-hidden="true">€</span>
            </span>
          </Field>
          <Field label="Leistungen" hint="Zum Beispiel Logo in der Abizeitung oder Banner am Abiball.">
            <textarea className="ui-input" rows={4} maxLength={1000} value={benefits} onChange={(event) => { setBenefits(event.target.value); setError(""); }} />
          </Field>
          <FormError message={error} />
        </ModalBody>
        <ModalFooter>
          <ModalCancel disabled={saving} />
          <Button type="submit" variant="primary" disabled={saving} aria-busy={saving}>
            {saving ? "Wird gespeichert …" : packageItem ? "Änderungen speichern" : "Paket anlegen"}
          </Button>
        </ModalFooter>
      </form>
    </Dialog>
  );
}

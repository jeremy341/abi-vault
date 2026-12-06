"use client";

import { useState, type FormEvent } from "react";
import { Button, DateField, Field, FormError, ModalBody, ModalCancel, ModalFooter, ModalHeader } from "@/components/kit";
import { Dialog } from "@/components/ui/dialog";
import { saveCompany, type SponsorCompany } from "@/features/sponsoring/actions/sponsoring";
import { berlinDay } from "@/features/sponsoring/berlin";
import { FOLLOW_UPS, followUpDay } from "./follow-up";
import { FollowUpChips } from "./FollowUpChips";
import { companyInput } from "./shared";

/** Plans the next step with a company without having to log a contact first. */
export function PlanStepDialog({ company, onClose, onChanged }: { company: SponsorCompany; onClose: () => void; onChanged: () => void }) {
  const [nextStep, setNextStep] = useState(company.nextStep || "Nachfassen");
  const [nextStepOn, setNextStepOn] = useState(company.nextStepOn || followUpDay(berlinDay(), FOLLOW_UPS[1].days));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function save(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    if (!nextStep.trim()) { setError("Schreibe kurz auf, was als Nächstes passiert."); return; }
    setSaving(true);
    setError("");
    const result = await saveCompany({ ...companyInput(company), nextStep, nextStepOn }).catch(() => null);
    setSaving(false);
    if (!result?.ok) { setError(result?.error === "FORBIDDEN" ? "Dafür fehlt dir die Berechtigung." : "Der Schritt konnte nicht gespeichert werden."); return; }
    onChanged();
    onClose();
  }

  return (
    <Dialog dialogClassName="sponsor-dialog" label="Nächsten Schritt planen" onClose={onClose}>
      <ModalHeader title="Nächsten Schritt planen" description={company.name} closeDisabled={saving} />
      <form onSubmit={save} noValidate>
        <ModalBody className="ui-form">
          <Field label="Nächster Schritt">
            <input className="ui-input" maxLength={300} value={nextStep} onChange={(event) => { setNextStep(event.target.value); setError(""); }} />
          </Field>
          <div className="sponsor-follow-up-block">
            <Field label="Fällig am"><DateField value={nextStepOn} onChange={setNextStepOn} /></Field>
            <FollowUpChips value={nextStepOn} onChange={setNextStepOn} />
          </div>
          <FormError message={error} />
        </ModalBody>
        <ModalFooter>
          <ModalCancel disabled={saving} />
          <Button type="submit" variant="primary" disabled={saving} aria-busy={saving}>{saving ? "Wird gespeichert …" : "Schritt speichern"}</Button>
        </ModalFooter>
      </form>
    </Dialog>
  );
}

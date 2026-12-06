"use client";

import { useState, type FormEvent } from "react";
import { Button, DateField, Field, FormError, ModalBody, ModalCancel, ModalFooter, ModalHeader, SearchSelect, Select } from "@/components/kit";
import { Dialog } from "@/components/ui/dialog";
import { addActivity, type SponsorCompany } from "@/features/sponsoring/actions/sponsoring";
import { ACTIVITY_KINDS, ACTIVITY_LABELS, SPONSOR_STATUS_LABELS, type ActivityKind } from "@/features/sponsoring/schemas/sponsoring";
import { berlinDay } from "@/features/sponsoring/berlin";
import { FollowUpChips } from "./FollowUpChips";
import type { ActivityPreset } from "./follow-up";

const MOVES = ["", "contacted", "replied", "negotiating", "declined"] as const;
type Move = (typeof MOVES)[number];

/** Writes down one contact with a company, and optionally moves the company on. */
export function ActivityDialog({ companies, companyId, preset, onClose, onChanged }: {
  companies: SponsorCompany[];
  /** Chosen in advance when it is opened from a company. */
  companyId?: string;
  preset?: ActivityPreset;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [chosen, setChosen] = useState(companyId ?? "");
  const company = companies.find((item) => item.id === chosen) ?? null;
  const [kind, setKind] = useState<ActivityKind>(preset?.kind ?? "email");
  const [occurredOn, setOccurredOn] = useState(berlinDay());
  const [summary, setSummary] = useState(preset?.summary ?? "");
  const [move, setMove] = useState<Move>(preset?.newStatus ?? "");
  const [nextStep, setNextStep] = useState(preset?.nextStep ?? company?.nextStep ?? "");
  const [nextStepOn, setNextStepOn] = useState(preset?.nextStepOn ?? company?.nextStepOn ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  function choose(id: string) {
    setChosen(id);
    const next = companies.find((item) => item.id === id);
    setNextStep(next?.nextStep ?? "");
    setNextStepOn(next?.nextStepOn ?? "");
    setError("");
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    if (!chosen) { setError("Wähle die Firma."); return; }
    if (!summary.trim()) { setError("Schreibe kurz auf, was besprochen oder geschickt wurde."); return; }
    setSaving(true);
    setError("");
    const result = await addActivity({
      companyId: chosen, kind, occurredOn, summary,
      newStatus: move === "" ? null : move,
      nextStep, nextStepOn,
    }).catch(() => null);
    setSaving(false);
    if (!result?.ok) { setError(result?.error === "FORBIDDEN" ? "Dafür fehlt dir die Berechtigung." : "Der Eintrag konnte nicht gespeichert werden."); return; }
    onChanged();
    onClose();
  }

  return (
    <Dialog dialogClassName="sponsor-dialog" label={preset?.title ?? "Kontakt erfassen"} onClose={onClose}>
      <ModalHeader title={preset?.title ?? "Kontakt erfassen"} description={company ? company.name : undefined} closeDisabled={saving} />
      <form onSubmit={save} noValidate>
        <ModalBody className="ui-form">
          {preset?.doneStep ? <p className="ui-muted">Erledigt: {preset.doneStep}. Wenn es weitergeht, plane gleich den nächsten Schritt.</p> : null}
          {companyId ? null : (
            <Field label="Firma">
              <SearchSelect value={chosen} onChange={choose} placeholder="Firma suchen …" options={companies.map((item) => ({ value: item.id, label: item.name }))} />
            </Field>
          )}
          <div className="ui-field-grid">
            <Field label="Art"><Select value={kind} onChange={setKind} options={ACTIVITY_KINDS.map((value) => ({ value, label: ACTIVITY_LABELS[value] }))} /></Field>
            <Field label="Datum"><DateField value={occurredOn} onChange={setOccurredOn} max={berlinDay()} /></Field>
          </div>
          <Field label="Was ist passiert?">
            <textarea className="ui-input" rows={3} maxLength={2000} placeholder="z. B. Herr Müller hat Interesse, schickt uns bis Freitag eine Antwort." value={summary} onChange={(event) => { setSummary(event.target.value); setError(""); }} />
          </Field>
          <Field label="Stand danach">
            <Select
              value={move}
              onChange={setMove}
              options={[{ value: "", label: company ? `Unverändert (${SPONSOR_STATUS_LABELS[company.status].label})` : "Unverändert" }, ...MOVES.filter(Boolean).map((value) => ({ value, label: SPONSOR_STATUS_LABELS[value as Exclude<Move, "">].label }))]}
            />
          </Field>
          <div className="sponsor-follow-up-block">
            <div className="ui-field-grid">
              <Field label="Nächster Schritt"><input className="ui-input" maxLength={300} placeholder="z. B. Nachfassen" value={nextStep} onChange={(event) => { setNextStep(event.target.value); setError(""); }} /></Field>
              <Field label="Fällig am"><DateField value={nextStepOn} onChange={setNextStepOn} /></Field>
            </div>
            <FollowUpChips value={nextStepOn} onChange={(day) => { setNextStepOn(day); if (day && !nextStep.trim()) setNextStep("Nachfassen"); setError(""); }} />
          </div>
          <FormError message={error} />
        </ModalBody>
        <ModalFooter>
          <ModalCancel disabled={saving} />
          <Button type="submit" variant="primary" disabled={saving} aria-busy={saving}>{saving ? "Wird gespeichert …" : "Eintrag speichern"}</Button>
        </ModalFooter>
      </form>
    </Dialog>
  );
}

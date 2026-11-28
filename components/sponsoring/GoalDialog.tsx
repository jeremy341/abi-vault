"use client";

import { useState, type FormEvent } from "react";
import { Button, DateField, Field, FormError, ModalBody, ModalCancel, ModalFooter, ModalHeader } from "@/components/kit";
import { Dialog } from "@/components/ui/dialog";
import { saveSponsoringGoal } from "@/features/sponsoring/actions/goal";
import { sponsoringGoalSchema, type SponsoringGoal } from "@/features/sponsoring/schemas/goal";
import { minorFromText, textFromMinor } from "./shared";

const ERRORS: Record<string, string> = {
  INVALID_GOAL: "Gib einen gültigen Zielbetrag und, falls gewünscht, eine gültige Frist ein.",
  FORBIDDEN: "Nur die Sponsoring-Leitung kann das Ziel ändern.",
  SPONSORING_FAILED: "Das Ziel konnte nicht gespeichert werden. Bitte versuche es erneut.",
};

/** Sets, updates, or clears the shared Sponsoring goal. */
export function GoalDialog({ goal, onClose, onSaved }: {
  goal: SponsoringGoal | null;
  onClose: () => void;
  onSaved: (goal: SponsoringGoal | null) => void;
}) {
  const [amount, setAmount] = useState(textFromMinor(goal?.amountMinor ?? null));
  const [deadline, setDeadline] = useState(goal?.deadline ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function persist(goalAmountMinor: number | null, goalDeadline: string | null) {
    if (saving) return;
    setSaving(true);
    setError("");
    const result = await saveSponsoringGoal({ goalAmountMinor, goalDeadline }).catch(() => null);
    setSaving(false);
    if (!result?.ok) {
      setError(ERRORS[result?.error ?? ""] ?? "Das Ziel konnte nicht gespeichert werden. Bitte versuche es erneut.");
      return;
    }
    onSaved(result.goal);
    onClose();
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (event.currentTarget.querySelector(".ui-date-field input[aria-invalid='true']")) {
      setError("Prüfe das Datum der Frist.");
      return;
    }
    const goalAmountMinor = minorFromText(amount);
    if (goalAmountMinor === undefined) {
      setError("Schreibe den Betrag zum Beispiel als 5.000 oder 5.000,50.");
      return;
    }
    if (goalAmountMinor === null) {
      setError("Gib einen Zielbetrag ein. Ein bestehendes Ziel kannst du unten entfernen.");
      return;
    }
    const parsed = sponsoringGoalSchema.safeParse({
      goalAmountMinor,
      goalDeadline: deadline || null,
    });
    if (!parsed.success) {
      setError("Der Zielbetrag muss größer als 0 sein. Prüfe auch die Frist.");
      return;
    }
    await persist(parsed.data.goalAmountMinor, parsed.data.goalDeadline ?? null);
  }

  return (
    <Dialog dialogClassName="sponsor-dialog" label="Sponsoring-Ziel" onClose={onClose}>
      <ModalHeader
        title={goal ? "Sponsoring-Ziel ändern" : "Sponsoring-Ziel festlegen"}
        description="Das Ziel gilt für die gesamte Klasse."
        closeDisabled={saving}
      />
      <form onSubmit={save} noValidate>
        <ModalBody className="ui-form">
          <Field label="Zielbetrag" hint="Nur Zusagen und bezahlte Beträge zählen zum Fortschritt.">
            <span className="ui-input-wrap">
              <input
                className="ui-input"
                inputMode="decimal"
                autoComplete="off"
                maxLength={24}
                placeholder="5.000,00"
                value={amount}
                onChange={(event) => { setAmount(event.target.value); setError(""); }}
                aria-label="Zielbetrag in Euro"
              />
              <span className="ui-input-suffix" aria-hidden="true">€</span>
            </span>
          </Field>
          <Field label="Frist" hint="Optional. Eine vergangene Frist wird als überfällig angezeigt.">
            <DateField value={deadline} onChange={(value) => { setDeadline(value); setError(""); }} />
          </Field>
          <FormError message={error} />
        </ModalBody>
        <ModalFooter>
          {goal ? (
            <Button
              variant="ghost"
              data-push="start"
              onClick={() => persist(null, null)}
              disabled={saving}
            >
              Ziel entfernen
            </Button>
          ) : null}
          <ModalCancel disabled={saving} />
          <Button type="submit" variant="primary" disabled={saving} aria-busy={saving}>
            {saving ? "Wird gespeichert …" : "Ziel speichern"}
          </Button>
        </ModalFooter>
      </form>
    </Dialog>
  );
}

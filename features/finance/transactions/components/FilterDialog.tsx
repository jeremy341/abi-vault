"use client";

import { useState } from "react";
import { Alert, Button, DateField, Field, ModalBody, ModalCancel, ModalFooter, ModalHeader, Select, Tabs } from "@/components/kit";
import { Dialog } from "@/components/ui/dialog";
import { amountRangeError, EXPENSE_CATEGORIES, type ExpenseCategory } from "../ledger";

export type DetailFilters = {
  category: "Alle" | ExpenseCategory;
  start: string;
  end: string;
  min: string;
  max: string;
  receipt: "Alle" | "Vorhanden" | "Fehlt";
  review: "Alle" | "Geprüft" | "Zu prüfen" | "Ungültig";
};

export const NO_DETAIL_FILTERS: DetailFilters = { category: "Alle", start: "", end: "", min: "", max: "", receipt: "Alle", review: "Alle" };

/** The filters that need more room than the toolbar has. Changes apply only on "Filter anwenden". */
export function FilterDialog({ value, receipts, onApply, onClose }: {
  value: DetailFilters;
  /** Students see no receipts, so they are not asked about them. */
  receipts: boolean;
  onApply: (next: DetailFilters) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(value);
  const [error, setError] = useState("");
  const set = <K extends keyof DetailFilters>(key: K) => (next: DetailFilters[K]) => setDraft((current) => ({ ...current, [key]: next }));

  function apply() {
    const problem = amountRangeError(draft.min, draft.max);
    if (problem) return setError(problem);
    onApply(draft);
  }

  return (
    <Dialog dialogClassName="finance-dialog" label="Transaktionen filtern" onClose={onClose}>
      <ModalHeader title="Filter" closeLabel="Filter schließen" />
      <ModalBody className="ui-form">
        <div className="ui-field-grid">
          <Field label="Kategorie" span={2}>
            <Select aria-label="Kategorie" value={draft.category} onChange={set("category")} options={[{ value: "Alle", label: "Alle Kategorien" }, ...EXPENSE_CATEGORIES.map((option) => ({ value: option, label: option }))]} />
          </Field>
          <Field label="Von">
            <DateField value={draft.start} onChange={set("start")} />
          </Field>
          <Field label="Bis">
            <DateField value={draft.end} onChange={set("end")} min={draft.start || undefined} />
          </Field>
          <Field label="Betrag ab">
            <input className="ui-input" inputMode="decimal" placeholder="0,00" value={draft.min} onChange={(event) => set("min")(event.target.value)} />
          </Field>
          <Field label="Betrag bis">
            <input className="ui-input" inputMode="decimal" placeholder="1000,00" value={draft.max} onChange={(event) => set("max")(event.target.value)} />
          </Field>
        </div>
        {receipts ? (
          <>
            <div className="ui-field">
              <span className="ui-label">Beleg</span>
              <Tabs label="Beleg" value={draft.receipt} onChange={set("receipt")} items={(["Alle", "Vorhanden", "Fehlt"] as const).map((option) => ({ value: option, label: option }))} />
            </div>
            <div className="ui-field">
              <span className="ui-label">Prüfstatus</span>
              <Tabs label="Prüfstatus" value={draft.review} onChange={set("review")} items={(["Alle", "Geprüft", "Zu prüfen", "Ungültig"] as const).map((option) => ({ value: option, label: option }))} />
            </div>
          </>
        ) : null}
        {error ? <Alert tone="danger">{error}</Alert> : null}
      </ModalBody>
      <ModalFooter>
        <Button variant="ghost" data-push="start" onClick={() => onApply(NO_DETAIL_FILTERS)}>Zurücksetzen</Button>
        <ModalCancel />
        <Button variant="primary" onClick={apply}>Filter anwenden</Button>
      </ModalFooter>
    </Dialog>
  );
}

"use client";

import { useState, type FormEvent } from "react";
import { Button, Field, FormError, ModalBody, ModalCancel, ModalFooter, ModalHeader } from "@/components/kit";
import { ReceiptPicker } from "@/components/receipts/ReceiptPicker";
import { Dialog } from "@/components/ui/dialog";
import { submitReimbursement } from "@/features/reimbursements/actions/mutations";

export function SubmitDialog({ onClose, onSuccess }: { onClose: () => void; onSuccess: () => void }) {
  const [receipt, setReceipt] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fields, setFields] = useState<Partial<Record<"amount" | "note" | "iban" | "receipt", string>>>({});

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (!receipt) { setFields({ receipt: "Bitte füge einen Beleg hinzu." }); return; }
    const input = new FormData(event.currentTarget);
    input.set("receipt", receipt);
    setBusy(true);
    setError("");
    setFields({});
    try {
      const result = await submitReimbursement(input);
      if (result.ok) { onSuccess(); return; }
      setFields(result.fieldErrors || {});
      setError(result.error);
    } catch { setError("Der Antrag wurde nicht bestätigt. Prüfe deine Anträge, bevor du es erneut versuchst."); }
    finally { setBusy(false); }
  }

  return <Dialog label="Auslage einreichen" onClose={() => { if (!busy) onClose(); }}>
    <ModalHeader title="Auslage einreichen" description="Was hast du für die Stufe bezahlt?" closeDisabled={busy} />
    <form onSubmit={submit}>
      <ModalBody>
        <div className="ui-form">
          <Field label="Betrag" error={fields.amount}>
            <span className="ui-input-wrap"><input name="amount" className="ui-input" inputMode="decimal" placeholder="0,00"
              maxLength={9} required disabled={busy} aria-invalid={Boolean(fields.amount)} /><span className="ui-input-suffix">€</span></span>
          </Field>
          <Field label="Verwendungszweck" error={fields.note}>
            <textarea name="note" className="ui-input" rows={2} placeholder="Was hast du gekauft und wofür?" maxLength={1000} required disabled={busy} aria-invalid={Boolean(fields.note)} />
          </Field>
          <div className="ui-field" role="group" aria-labelledby="reimb-receipt-label">
            <span className="ui-label" id="reimb-receipt-label">Beleg</span>
            <ReceiptPicker file={receipt} onChange={(file) => { setReceipt(file); setFields((old) => ({ ...old, receipt: undefined })); }} maxMiB={4} disabled={busy} />
            {fields.receipt && <span className="ui-error-text" role="alert">{fields.receipt}</span>}
          </div>
          <Field label="IBAN (optional)" error={fields.iban} hint="Nur die Admins deiner Stufe können die vollständige IBAN zur Erstattung einsehen.">
            <input name="iban" className="ui-input" placeholder="DE…" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={48} disabled={busy} aria-invalid={Boolean(fields.iban)} />
          </Field>
          <FormError message={error} />
        </div>
      </ModalBody>
      <ModalFooter><ModalCancel disabled={busy} /><Button type="submit" variant="primary" disabled={busy}>{busy ? "Wird eingereicht …" : "Antrag einreichen"}</Button></ModalFooter>
    </form>
  </Dialog>;
}

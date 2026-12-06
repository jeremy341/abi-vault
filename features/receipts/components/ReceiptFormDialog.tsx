"use client";

import { useRef, useState } from "react";
import { Alert, Button, Field, ModalBody, ModalCancel, ModalFooter, ModalHeader } from "@/components/kit";
import { renamedFile } from "@/components/receipts/prepare-file";
import { ReceiptPicker } from "@/components/receipts/ReceiptPicker";
import { Dialog } from "@/components/ui/dialog";
import { updateReceiptMetadata, uploadReceipt } from "@/features/receipts/actions/receipts";
import { TransactionPicker, type TransactionChoice } from "./TransactionPicker";

export type EditableReceipt = { id: string; file: string; transaction: string; transactionId: string | null };

/** Adds a receipt, or renames and reassigns one that exists. */
export function ReceiptFormDialog({ editing, onClose, onSaved }: { editing: EditableReceipt | null; onClose: () => void; onSaved: (message: string) => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState(editing?.file ?? "");
  const [booking, setBooking] = useState<TransactionChoice>(editing?.transactionId ? { id: editing.transactionId, label: editing.transaction } : null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(false);
  const heading = editing ? "Beleg bearbeiten" : "Beleg hinzufügen";

  async function submit() {
    if (inFlight.current) return;
    if (editing ? !name.trim() : !file) return setError(editing ? "Bitte einen Dateinamen eingeben." : "Bitte zuerst ein Foto oder eine Datei wählen.");
    inFlight.current = true;
    setSaving(true);
    setError("");
    try {
      if (editing) {
        const result = await updateReceiptMetadata({ receiptId: editing.id, fileName: name.trim(), transactionId: booking?.id ?? null });
        if (!result.success) return setError(result.error.message);
        onSaved("Die Änderungen sind gespeichert.");
        return;
      }
      const data = new FormData();
      data.set("file", renamedFile(file as File, name));
      if (booking) data.set("transactionId", booking.id);
      const result = await uploadReceipt(data);
      if (!result.success) return setError(result.error.message);
      onSaved(booking ? `Der Beleg zu „${booking.label}“ wartet auf die Prüfung.` : "Der Beleg ist gespeichert. Er ist noch keiner Buchung zugeordnet.");
    } catch {
      setError("Das Speichern wurde nicht bestätigt. Prüfe die Liste, bevor du es erneut versuchst.");
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  return (
    <Dialog dialogClassName="finance-dialog" label={heading} onClose={() => { if (!saving) onClose(); }}>
      <ModalHeader title={heading} description={editing ? "Der Prüfstatus bleibt unverändert." : undefined} closeDisabled={saving} />
      <form onSubmit={(event) => { event.preventDefault(); void submit(); }} noValidate>
        <ModalBody className="ui-form">
          {!editing ? <ReceiptPicker file={file} onChange={(next) => { setFile(next); setName(next?.name ?? ""); setError(""); }} disabled={saving} /> : null}
          {editing || file ? (
            <Field label="Dateiname">
              <input className="ui-input" maxLength={250} placeholder="z. B. Rechnung_Mai_2026.pdf" value={name} onChange={(event) => setName(event.target.value)} />
            </Field>
          ) : null}
          <TransactionPicker value={booking} onChange={setBooking} />
          {error ? <Alert tone="danger">{error}</Alert> : null}
        </ModalBody>
        <ModalFooter>
          <ModalCancel disabled={saving} />
          <Button type="submit" variant="primary" disabled={saving || (!editing && !file)} aria-busy={saving}>
            {saving ? (editing ? "Wird gespeichert …" : "Wird hochgeladen …") : editing ? "Änderungen speichern" : "Beleg hinzufügen"}
          </Button>
        </ModalFooter>
      </form>
    </Dialog>
  );
}

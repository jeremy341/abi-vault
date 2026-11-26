"use client";

import { useState } from "react";
import { Alert, Button } from "@/components/kit";
import { uploadReceipt } from "@/features/receipts/actions/receipts";
import { ReceiptPicker } from "./ReceiptPicker";

/** Adds a receipt to a booking that has none yet. */
export function AttachReceipt({ transactionId, onAttached }: { transactionId: string; onAttached: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function attach() {
    if (!file || saving) return;
    setSaving(true);
    setError("");
    const data = new FormData();
    data.set("file", file);
    data.set("transactionId", transactionId);
    try {
      const result = await uploadReceipt(data);
      if (!result.success) {
        setError(result.error.message);
        setSaving(false);
        return;
      }
      onAttached();
    } catch {
      setError("Der Beleg konnte nicht hochgeladen werden.");
      setSaving(false);
    }
  }

  return (
    <div className="ui-attach">
      <span className="ui-label">Beleg hinzufügen</span>
      <ReceiptPicker file={file} onChange={(next) => { setFile(next); setError(""); }} disabled={saving} />
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {file ? (
        <Button variant="primary" onClick={attach} disabled={saving} aria-busy={saving}>
          {saving ? "Wird hochgeladen …" : "Beleg speichern"}
        </Button>
      ) : null}
    </div>
  );
}

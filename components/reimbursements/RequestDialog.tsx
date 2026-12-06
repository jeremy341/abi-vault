"use client";

import { ExternalLink, Eye, EyeOff, FileText } from "lucide-react";
import { useState } from "react";
import { Button, Facts, FormError, ModalBody, ModalCancel, ModalFooter, ModalHeader, Status, Tile } from "@/components/kit";
import { buttonClass } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { completeReimbursement } from "@/features/reimbursements/actions/mutations";
import { getReimbursementForReview } from "@/features/reimbursements/actions/queries";
import type { ReimbursementRequest } from "@/features/reimbursements/schemas/types";
import { ReviewActionPanel } from "./ReviewActionPanel";
import { RequestHistory } from "./RequestHistory";
import { dateLabel, euro, statusLabel } from "./format";

export function RequestDialog({ request, canReview, onClose, onSuccess }: { request: ReimbursementRequest; canReview: boolean; onClose: () => void; onSuccess: (message: string) => void }) {
  const [iban, setIban] = useState<string | null>(null);
  const [loadingIban, setLoadingIban] = useState(false);
  const [error, setError] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const pending = request.status === "pending";
  const review = canReview && pending && !editing;
  const title = review ? "Erstattung prüfen" : "Erstattungsdetails";

  async function toggleIban() {
    if (iban) { setIban(null); return; }
    if (!review || loadingIban) return;
    setLoadingIban(true);
    setError("");
    try {
      const details = await getReimbursementForReview(request.id);
      if (details?.status === "pending" && details.iban) setIban(details.iban);
      else setError("Die vollständige IBAN ist nicht mehr verfügbar.");
    } catch { setError("Die IBAN konnte nicht geladen werden. Versuche es erneut."); }
    finally { setLoadingIban(false); }
  }

  async function complete() {
    if (!review || !confirmed || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await completeReimbursement(request.id, request.revision);
      if (result.ok) { setIban(null); onSuccess("Der Antrag ist als erstattet markiert."); return; }
      setError(result.error);
    } catch { setError("Die Erstattung wurde nicht bestätigt. Lade die Übersicht neu, um den Status zu prüfen."); }
    finally { setBusy(false); }
  }

  return <Dialog label={title} onClose={() => { if (!busy) onClose(); }}>
    <ModalHeader title={title} description={canReview ? (request.submittedByName || (request.isOwn ? "Dein Antrag" : "Antrag eines Mitglieds")) : "Dein Antrag"} closeDisabled={busy} />
    <ModalBody>
      <div className="ui-form">
        <Facts items={[
          { label: "Betrag", value: <strong>{euro(request.amountCents)}</strong> },
          { label: "Status", value: <Status tone={pending || request.status === "needs_correction" ? "warning" : "neutral"}>{statusLabel[request.status]}</Status> },
          { label: "Eingereicht am", value: dateLabel(request.submittedAt) },
          ...(request.completedAt ? [{ label: "Erstattet am", value: dateLabel(request.completedAt) }] : []),
        ]} />
        {request.correctionReason && <div className="ui-field reimb-action-panel"><span className="ui-label">Bitte korrigieren</span><p className="reimb-note">{request.correctionReason}</p></div>}
        <div className="ui-field"><span className="ui-label">Verwendungszweck</span><p className="reimb-note">{request.note}</p></div>
        <div className="ui-field"><span className="ui-label">Beleg</span>
          <a className="ui-file reimb-receipt" href={`/api/reimbursements/${encodeURIComponent(request.id)}/receipt`} target="_blank" rel="noopener noreferrer">
            <Tile><FileText /></Tile><span className="ui-row-text"><span className="ui-row-title">{request.receiptName}</span><span className="ui-row-sub">Beleg in neuem Tab öffnen</span></span><ExternalLink size={16} aria-hidden="true" />
          </a>
        </div>
        <div className="ui-field"><span className="ui-label">IBAN</span><div className="reimb-bank">
          <span className="reimb-iban">{(review && iban?.match(/.{1,4}/g)?.join(" ")) || request.ibanMasked || "Nicht angegeben"}</span>
          {review && request.ibanMasked && <button type="button" {...buttonClass("ghost","sm")} disabled={busy || loadingIban} onClick={toggleIban} aria-pressed={Boolean(iban)}>
            {iban ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}{loadingIban ? "Wird geladen …" : iban ? "IBAN verbergen" : "IBAN anzeigen"}
          </button>}
        </div></div>
        <ReviewActionPanel request={request} canReview={canReview} busy={busy} setBusy={setBusy} onSuccess={onSuccess} onEditingChange={(active) => { setEditing(active); setConfirmed(false); setIban(null); }} />
        <RequestHistory id={request.id} />
        {review && <label className="ui-check">
          <input type="checkbox" checked={confirmed} disabled={busy} onChange={(event) => setConfirmed(event.target.checked)} />
          <span>Ich bestätige, dass die Person das Geld erhalten hat.</span>
        </label>}
        <FormError message={error} />
      </div>
    </ModalBody>
    <ModalFooter><ModalCancel disabled={busy}>Schließen</ModalCancel>
      {review && <Button variant="primary" onClick={complete} disabled={!confirmed || busy}>{busy ? "Wird gespeichert …" : "Als erstattet markieren"}</Button>}
    </ModalFooter>
  </Dialog>;
}

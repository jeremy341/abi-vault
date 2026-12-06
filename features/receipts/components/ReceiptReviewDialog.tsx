"use client";

import { Check, CircleAlert, Download, RotateCcw, SkipForward, X } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { Alert, Button, Facts, ModalBody, ModalCancel, ModalFooter, ModalHeader, Status } from "@/components/kit";
import { formatEuro } from "@/lib/ledger/format";

export type ReceiptReviewDecision = "approved" | "rejected" | "pending";

export type ReceiptReviewDialogReceipt = {
  file: string;
  type: string;
  transaction: string;
  date: string;
  /** Null while the receipt belongs to no booking: then there is no amount to show. */
  amount: number | null;
  status: string;
  needsOtherReviewer?: boolean;
  createdByName?: string | null;
  createdAt?: string | null;
  uploadedByName?: string | null;
  uploadedAt?: string | null;
  reviewedByName?: string | null;
  reviewedAt?: string | null;
};

type ReceiptReviewDialogProps = {
  receipt: ReceiptReviewDialogReceipt;
  previewUrl: string | null;
  previewLoading: boolean;
  previewError: string;
  saving: boolean;
  error: string;
  onClose: () => void;
  onDecision: (decision: ReceiptReviewDecision) => void;
  /** Without the right to review, the receipt is only shown. */
  canReview?: boolean;
  /** Set while working through the waiting receipts one after another. */
  queue?: { position: number; total: number; onSkip: () => void };
};

function decisionLabel(decision: ReceiptReviewDecision) {
  if (decision === "approved") return "Geprüft";
  if (decision === "rejected") return "Ungültig";
  return "Zu prüfen";
}

function formatTimestamp(value: string | null | undefined) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString("de-DE", { dateStyle: "medium", timeStyle: "short" });
}

function person(name: string, when: string | null | undefined) {
  const stamp = formatTimestamp(when);
  return stamp ? `${name} · ${stamp}` : name;
}

export function ReceiptReviewDialog({
  receipt,
  previewUrl,
  previewLoading,
  previewError,
  saving,
  error,
  onClose,
  onDecision,
  canReview = true,
  queue,
}: ReceiptReviewDialogProps) {
  const isPdf = receipt.type === "PDF";
  const waitingForOtherReviewer = receipt.needsOtherReviewer && receipt.status !== decisionLabel("approved");
  const tone = receipt.status === "Geprüft" ? "success" : receipt.status === "Ungültig" ? "danger" : "warning";

  const heading = canReview ? "Beleg prüfen" : "Beleg";

  return (
    <Dialog label={heading} size="xl" onClose={() => { if (!saving) onClose(); }}>
      <ModalHeader title={heading} description={queue ? `${queue.position} von ${queue.total} · ${receipt.file}` : receipt.file} closeDisabled={saving} />
      <ModalBody>
        <div className="ui-review">
          <div className="ui-review-preview">
            {previewLoading ? (
              <span className="ui-inline-loading" role="status">
                <span className="ui-spinner" aria-hidden="true" /> Beleg wird geladen…
              </span>
            ) : previewUrl ? (
              isPdf ? (
                <iframe title={`Vorschau von ${receipt.file}`} src={previewUrl} />
              ) : (
                /* eslint-disable-next-line @next/next/no-img-element -- signed storage URLs are not known to next/image at build time. */
                <img width="1200" height="900" src={previewUrl} alt={`Vorschau des Belegs ${receipt.file}`} />
              )
            ) : (
              <span className="ui-inline-loading">
                <CircleAlert aria-hidden="true" width={18} height={18} />
                {previewError || "Die Vorschau konnte nicht geladen werden."}
              </span>
            )}
          </div>

          <aside aria-label="Belegdetails">
            <Facts
              items={[
                { label: "Status", value: <Status tone={tone}>{receipt.status}</Status> },
                { label: "Transaktion", value: receipt.transaction },
                { label: "Datum", value: receipt.date },
                ...(receipt.amount === null ? [] : [{ label: "Betrag", value: formatEuro(Math.round(receipt.amount * 100), { sign: "always" }) }]),
                ...(receipt.createdByName ? [{ label: "Erstellt von", value: person(receipt.createdByName, receipt.createdAt) }] : []),
                ...(receipt.uploadedByName ? [{ label: "Hochgeladen von", value: person(receipt.uploadedByName, receipt.uploadedAt) }] : []),
                ...(receipt.reviewedByName ? [{ label: "Geprüft von", value: person(receipt.reviewedByName, receipt.reviewedAt) }] : []),
              ]}
            />
            {previewUrl ? (
              <a className="ui-btn" data-variant="secondary" data-block="true" href={previewUrl} target="_blank" rel="noreferrer" download={receipt.file}>
                <Download aria-hidden="true" /> Beleg herunterladen
              </a>
            ) : null}
          </aside>
        </div>
        {waitingForOtherReviewer ? (
          <div id="receipt-four-eyes-explanation">
            <Alert tone="warning">
              Du hast den Beleg hochgeladen oder die Buchung angelegt. Solange eine zweite prüfberechtigte Person verfügbar ist, muss sie den Beleg freigeben.
            </Alert>
          </div>
        ) : null}
        {error ? <Alert tone="danger">{error}</Alert> : null}
      </ModalBody>
      <ModalFooter>
        {!canReview ? <ModalCancel>Schließen</ModalCancel> : null}
        {canReview && queue ? (
          <Button variant="ghost" data-push="start" onClick={queue.onSkip} disabled={saving}>
            <SkipForward aria-hidden="true" /> Überspringen
          </Button>
        ) : null}
        {(!canReview ? [] : queue ? ["rejected", "approved"] as const : ["pending", "rejected", "approved"] as const).map((decision) => {
          const alreadyApproved = decision === "approved" && receipt.status === decisionLabel(decision);
          const blocked = decision === "approved" && Boolean(waitingForOtherReviewer);
          return (
            <Button
              key={decision}
              variant={decision === "approved" ? "primary" : decision === "rejected" ? "danger" : "ghost"}
              data-push={decision === "pending" ? "start" : undefined}
              aria-current={receipt.status === decisionLabel(decision) ? "true" : undefined}
              onClick={() => onDecision(decision)}
              disabled={saving || blocked || alreadyApproved}
              aria-busy={saving}
              aria-describedby={blocked ? "receipt-four-eyes-explanation" : undefined}
            >
              {decision === "approved" ? <Check aria-hidden="true" /> : decision === "rejected" ? <X aria-hidden="true" /> : <RotateCcw aria-hidden="true" />}
              {blocked ? "Wartet auf eine zweite Person" : saving ? "Speichern …" : decisionLabel(decision)}
            </Button>
          );
        })}
      </ModalFooter>
    </Dialog>
  );
}

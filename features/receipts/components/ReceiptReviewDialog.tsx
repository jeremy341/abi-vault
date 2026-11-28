"use client";

import { Check, CircleAlert, Download, RotateCcw, X } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { Alert, Button, Facts, ModalBody, ModalFooter, ModalHeader, Status } from "@/components/kit";

export type ReceiptReviewDecision = "approved" | "rejected" | "pending";

export type ReceiptReviewDialogReceipt = {
  file: string;
  type: string;
  transaction: string;
  date: string;
  amount: number;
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
}: ReceiptReviewDialogProps) {
  const isPdf = receipt.type === "PDF";
  const waitingForOtherReviewer = receipt.needsOtherReviewer && receipt.status !== decisionLabel("approved");
  const tone = receipt.status === "Geprüft" ? "success" : receipt.status === "Ungültig" ? "danger" : "warning";

  return (
    <Dialog label="Beleg prüfen" size="xl" onClose={() => { if (!saving) onClose(); }}>
      <ModalHeader title="Beleg prüfen" description={receipt.file} closeDisabled={saving} />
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
                { label: "Betrag", value: receipt.amount.toLocaleString("de-DE", { style: "currency", currency: "EUR" }) },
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
        {(["pending", "rejected", "approved"] as const).map((decision) => {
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

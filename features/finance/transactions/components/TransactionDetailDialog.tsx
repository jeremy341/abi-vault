"use client";

import { Copy } from "lucide-react";
import { AttachReceipt } from "@/components/receipts/AttachReceipt";
import { Button, Facts, ModalBody, ModalFooter, ModalHeader, Status } from "@/components/kit";
import { Dialog } from "@/components/ui/dialog";
import type { TransactionListItem } from "@/features/finance/actions/queries";
import { formatEuro } from "@/lib/ledger/format";
import { receiptMissingLabel, receiptReminderIsDue } from "../ledger";

export function isoToGerman(value: string) {
  return value ? value.slice(0, 10).split("-").reverse().join(".") : "Ohne Datum";
}

/** One booking with everything known about it, and what may be done with it. */
export function TransactionDetailDialog({ booking, mayAttach, onClose, onAttached, onReceipt, onDuplicate, onEdit, onArchive }: {
  booking: TransactionListItem;
  mayAttach: boolean;
  onClose: () => void;
  onAttached: () => void;
  onReceipt?: () => void;
  onDuplicate?: () => void;
  onEdit?: () => void;
  onArchive?: () => void;
}) {
  const missing = receiptMissingLabel(booking);
  const canAddReceipt = mayAttach && Boolean(booking.canAttach) && (!booking.receiptId || booking.reviewStatus === "Ungültig");
  return (
    <Dialog dialogClassName="finance-dialog" label="Transaktionsdetails" onClose={onClose}>
      <ModalHeader title={booking.title} closeLabel="Details schließen" />
      <ModalBody>
        <div className="ui-hero-value" data-size="modal">{formatEuro(booking.amountMinor, { sign: "always" })}</div>
        <Facts
          items={[
            { label: "Datum", value: isoToGerman(booking.date) },
            { label: "Kategorie", value: booking.category },
            { label: "Kasse", value: booking.account },
            ...(booking.fromBank ? [{ label: "Herkunft", value: "Von der Bank übernommen" }] : []),
            ...(booking.createdByName ? [{ label: "Erfasst von", value: booking.createdByName }] : []),
            ...(booking.receiptFile ? [{ label: "Beleg", value: booking.receiptFile }] : []),
            ...(booking.receiptFile ? [{ label: "Prüfstatus", value: <Status tone={booking.reviewStatus === "Geprüft" ? "success" : booking.reviewStatus === "Ungültig" ? "danger" : "warning"}>{booking.reviewStatus}</Status> }] : []),
            ...(missing ? [{ label: "Offen", value: <Status tone={receiptReminderIsDue(booking) ? "danger" : "warning"}>{missing}</Status> }] : []),
          ]}
        />
        {canAddReceipt ? <AttachReceipt key={booking.id} transactionId={booking.id} onAttached={onAttached} /> : null}
      </ModalBody>
      {onReceipt || onDuplicate || onEdit || onArchive ? (
        <ModalFooter>
          {onArchive ? <Button variant="danger" data-push="start" onClick={onArchive}>Löschen</Button> : null}
          {onDuplicate ? <Button variant="ghost" onClick={onDuplicate}><Copy aria-hidden="true" /> Duplizieren</Button> : null}
          {onReceipt ? <Button onClick={onReceipt}>{booking.reviewStatus === "Zu prüfen" ? "Beleg prüfen" : "Beleg ansehen"}</Button> : null}
          {onEdit ? <Button variant="primary" onClick={onEdit}>Bearbeiten</Button> : null}
        </ModalFooter>
      ) : null}
    </Dialog>
  );
}

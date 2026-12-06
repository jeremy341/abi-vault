"use client";

import { Camera, Check, Paperclip, ShieldCheck } from "lucide-react";
import { useRef, useState, type ChangeEvent } from "react";
import { Alert, Button, Card, DateMark, EmptyState, List, Row, SkeletonRows, Status } from "@/components/kit";
import { prepareReceiptFile } from "@/components/receipts/prepare-file";
import type { TransactionListItem } from "@/features/finance/actions/queries";
import { receiptMissingLabel, receiptReminderIsDue } from "@/features/finance/transactions/ledger";
import type { useTransactionFeed } from "@/features/finance/transactions/use-transaction-feed";
import { formatEuro } from "@/lib/ledger/format";
import { uploadReceipt } from "../actions/receipts";
import { walkthroughQueue } from "../logic/walkthrough";

/** Expenses that still need an approved receipt, each with its next step one tap away. */
export function MissingReceipts({ feed, mayUpload, canDecide, onAttached, onReview, onWalkthrough }: {
  feed: ReturnType<typeof useTransactionFeed>;
  mayUpload: boolean;
  canDecide: (booking: TransactionListItem) => boolean;
  onAttached: (booking: TransactionListItem) => void;
  onReview: (booking: TransactionListItem) => void;
  /** Starts the round through all bookings that can take a receipt. */
  onWalkthrough?: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const target = useRef<TransactionListItem | null>(null);
  const [uploading, setUploading] = useState("");
  const [problem, setProblem] = useState<{ id: string; text: string } | null>(null);

  function choose(booking: TransactionListItem) {
    target.current = booking;
    setProblem(null);
    /* Must run inside the tap, or the system refuses to open camera and files. */
    input.current?.click();
  }

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const chosen = event.target.files?.[0];
    event.target.value = "";
    const booking = target.current;
    if (!chosen || !booking) return;
    setUploading(booking.id);
    try {
      const prepared = await prepareReceiptFile(chosen);
      if (!prepared.ok) return setProblem({ id: booking.id, text: prepared.error });
      const data = new FormData();
      data.set("file", prepared.file);
      data.set("transactionId", booking.id);
      const result = await uploadReceipt(data);
      if (!result.success) return setProblem({ id: booking.id, text: result.error.message });
      onAttached(booking);
    } catch {
      setProblem({ id: booking.id, text: "Der Beleg konnte nicht hochgeladen werden." });
    } finally {
      setUploading("");
    }
  }

  if (feed.loading) return <Card flush><SkeletonRows rows={5} label="Offene Belege werden geladen…" /></Card>;
  if (feed.error && !feed.items.length) {
    return <Alert tone="danger" action={<Button size="sm" onClick={feed.retry}>Erneut laden</Button>}>Die offenen Belege konnten nicht geladen werden.</Alert>;
  }
  if (!feed.items.length) {
    return <Card><EmptyState icon={<Check />} title="Kein Beleg fehlt" description="Jede Ausgabe, die einen Beleg braucht, hat einen geprüften." /></Card>;
  }

  const walkthroughOpen = Boolean(onWalkthrough) && walkthroughQueue(feed.items, mayUpload).length > 0;

  return (
    <>
      {/* No capture attribute: phones and tablets then offer camera, photo library and files. */}
      <input ref={input} type="file" accept=".pdf,image/jpeg,image/png" hidden onChange={upload} />
      {feed.error ? <Alert tone="danger" action={<Button size="sm" onClick={feed.retry}>Erneut laden</Button>}>Die Liste ist nicht mehr aktuell.</Alert> : null}
      <Card
        title="Ausgaben ohne geprüften Beleg"
        count={feed.totalCount}
        description={walkthroughOpen ? "Fotografiere sie der Reihe nach oder hänge einen Beleg direkt an eine Buchung." : undefined}
        actions={walkthroughOpen ? <Button size="sm" onClick={onWalkthrough}><Camera aria-hidden="true" /> Der Reihe nach</Button> : undefined}
        flush
        clip
      >
        <List>
          {feed.items.map((booking) => {
            const waiting = Boolean(booking.receiptId) && booking.reviewStatus === "Zu prüfen";
            const busy = uploading === booking.id;
            return (
              <Row
                key={booking.id}
                leading={<DateMark date={new Date(`${booking.date}T00:00:00`)} />}
                title={booking.title}
                subtitle={
                  <span className="receipts-state">
                    <Status tone={receiptReminderIsDue(booking) ? "danger" : "warning"}>
                      {waiting ? "Wartet auf Prüfung" : booking.reviewStatus === "Ungültig" && booking.receiptId ? "Beleg ungültig" : receiptMissingLabel(booking)}
                    </Status>
                    <span className="ui-wide-only">{booking.category} · {booking.account}</span>
                    {problem?.id === booking.id ? <span className="ui-error-text" role="alert">{problem.text}</span> : null}
                  </span>
                }
                trailing={<span className="ui-amount">{formatEuro(booking.amountMinor, { sign: "always" })}</span>}
                actions={
                  waiting ? (
                    <Button className="receipts-attach" size="sm" onClick={() => onReview(booking)} aria-label={`Beleg zu ${booking.title} ${canDecide(booking) ? "prüfen" : "ansehen"}`}>
                      <ShieldCheck aria-hidden="true" /><span className="receipts-attach-label">{canDecide(booking) ? "Prüfen" : "Ansehen"}</span>
                    </Button>
                  ) : mayUpload && booking.canAttach ? (
                    <Button className="receipts-attach" size="sm" onClick={() => choose(booking)} disabled={Boolean(uploading)} aria-busy={busy} aria-label={`Beleg zu ${booking.title} anhängen`}>
                      {busy ? <span className="ui-spinner" aria-hidden="true" /> : <Paperclip aria-hidden="true" />}
                      <span className="receipts-attach-label">{busy ? "Lädt …" : "Anhängen"}</span>
                    </Button>
                  ) : undefined
                }
              />
            );
          })}
        </List>
      </Card>
      {feed.hasMore ? (
        <div className="ledger-more">
          <Button onClick={feed.loadMore} disabled={feed.loadingMore || feed.error} aria-busy={feed.loadingMore}>{feed.loadingMore ? "Wird geladen …" : "Weitere laden"}</Button>
          <span>{feed.items.length} von {feed.totalCount}</span>
        </div>
      ) : null}
    </>
  );
}

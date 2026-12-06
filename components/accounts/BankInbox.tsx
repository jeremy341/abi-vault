"use client";

import { Landmark, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Alert, Button, ButtonLink, Card, DateMark, List, Row } from "@/components/kit";
import { findLikelyDuplicate } from "@/lib/ledger/duplicates";
import { getBankDuplicateBookingsForCurrentOrganization } from "@/features/finance/actions/queries";
import { AcceptSuggestionDialog } from "./AcceptSuggestionDialog";
import { bankErrorText, bankMoney, emptyBankSnapshot, type BankSnapshot, type BankSuggestion } from "./bank-types";

const SHOWN = 4;

type Booking = { id: string; title: string; amountMinor: number; date: string; fromBank: boolean };

/**
 * New bank entries, shown above the bookings. They are not bookings yet and count nowhere
 * until someone accepts them. For students, or with bank data switched off, nothing appears.
 */
export function BankInbox({ bookings, onBooked }: { bookings: ReadonlyArray<Booking>; onBooked: () => void }) {
  const [snapshot, setSnapshot] = useState<BankSnapshot>(emptyBankSnapshot);
  const [accepting, setAccepting] = useState<BankSuggestion | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [duplicateBookings, setDuplicateBookings] = useState<Map<string, Booking>>(new Map());
  const [message, setMessage] = useState<{ tone: "success" | "warning" | "danger"; text: string } | null>(null);

  const load = useCallback(async () => {
    const response = await fetch("/api/accounts", { cache: "no-store" });
    /* 403 and 404 mean this person or this installation has no bank area. */
    if (!response.ok) return;
    const nextSnapshot = { ...emptyBankSnapshot, ...(await response.json() as Partial<BankSnapshot>) };
    setSnapshot(nextSnapshot);
    if (!nextSnapshot.suggestions.length) {
      setDuplicateBookings(new Map());
      return;
    }
    setDuplicateBookings(new Map());
    const result = await getBankDuplicateBookingsForCurrentOrganization(nextSnapshot.suggestions.map((suggestion) => ({
      id: suggestion.id,
      amountMinor: suggestion.amount_minor,
      bookedAt: suggestion.booked_at,
    })));
    setDuplicateBookings(result.ok
      ? new Map(result.items.map(({ suggestionId, booking }) => [suggestionId, {
        ...booking,
        amountMinor: Number(booking.amountMinor),
      }]))
      : new Map());
  }, []);

  useEffect(() => {
    void Promise.resolve().then(load).catch(() => {});
  }, [load]);

  const active = snapshot.connections.filter((connection) => connection.status === "active");
  if (!active.length && !snapshot.suggestions.length) return null;

  async function sync() {
    setSyncing(true);
    setMessage(null);
    let failure = "";
    for (const connection of active) {
      try {
        const response = await fetch("/api/accounts/sync", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ connectionId: connection.id }) });
        if (!response.ok) {
          const body = await response.json().catch(() => ({})) as { error?: string };
          throw new Error(body.error ?? "SYNC_FAILED");
        }
      } catch (caught) {
        failure = bankErrorText(caught, "SYNC_FAILED");
      }
    }
    await load().catch(() => {});
    setMessage(failure ? { tone: "danger", text: failure } : { tone: "success", text: "Die Bank wurde abgerufen." });
    setSyncing(false);
  }

  const duplicateOf = (suggestion: BankSuggestion) =>
    duplicateBookings.get(suggestion.id)?.title
      ?? findLikelyDuplicate({ amountMinor: Number(suggestion.amount_minor), date: suggestion.booked_at }, bookings)?.title
      ?? null;
  const visible = showAll ? snapshot.suggestions : snapshot.suggestions.slice(0, SHOWN);
  const count = snapshot.suggestions.length;

  return (
    <>
      {message ? <Alert tone={message.tone}>{message.text}</Alert> : null}
      <Card
        title="Neu von der Bank"
        count={count || undefined}
        description={count ? "Zählt erst, wenn du die Buchung annimmst. Gebuchte Umsätze der Bank, keine vorgemerkten." : "Nichts Neues. Vorgemerkte Kartenzahlungen erscheinen erst, wenn die Bank sie gebucht hat."}
        flush
        clip
        actions={
          <>
            {active.length ? (
              <Button size="sm" onClick={sync} disabled={syncing} aria-busy={syncing}>
                <RefreshCw aria-hidden="true" /> {syncing ? "Wird abgerufen" : "Bank abrufen"}
              </Button>
            ) : null}
            <ButtonLink size="sm" variant="ghost" href="/dashboard/connections">Verwalten</ButtonLink>
          </>
        }
      >
        {count ? (
          <List>
            {visible.map((suggestion) => {
              const duplicate = duplicateOf(suggestion);
              return (
                <Row
                  key={suggestion.id}
                  className="ui-row-wrap"
                  leading={<DateMark date={new Date(`${suggestion.booked_at}T00:00:00`)} />}
                  title={suggestion.counterparty || suggestion.description}
                  subtitle={duplicate ? `Schon gebucht? Ähnlich wie „${duplicate}“` : suggestion.counterparty ? suggestion.description : undefined}
                  trailing={<span className="ui-amount" data-tone={suggestion.amount_minor > 0 ? "in" : undefined}>{bankMoney(suggestion.amount_minor, suggestion.currency)}</span>}
                  actions={<Button size="sm" onClick={() => { setMessage(null); setAccepting(suggestion); }}><Landmark aria-hidden="true" /> Buchen</Button>}
                />
              );
            })}
          </List>
        ) : null}
        {count > SHOWN ? (
          <div className="ui-card-more">
            <Button size="sm" variant="ghost" onClick={() => setShowAll((current) => !current)}>{showAll ? "Weniger anzeigen" : `Alle ${count} anzeigen`}</Button>
          </div>
        ) : null}
      </Card>

      {accepting ? (
        <AcceptSuggestionDialog
          suggestion={accepting}
          snapshot={snapshot}
          duplicate={duplicateOf(accepting)}
          onClose={() => setAccepting(null)}
          onAccepted={(warning) => {
            setAccepting(null);
            setMessage(warning ? { tone: "warning", text: warning } : { tone: "success", text: "Die Buchung wurde gespeichert." });
            void load().catch(() => {});
            onBooked();
          }}
        />
      ) : null}
    </>
  );
}

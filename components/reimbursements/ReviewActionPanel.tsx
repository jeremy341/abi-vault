"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Field, FormError, SearchSelect } from "@/components/kit";
import { ReceiptPicker } from "@/components/receipts/ReceiptPicker";
import { linkReimbursementBooking, unlinkReimbursementBooking, requestCorrection, resubmitReimbursement, withdrawReimbursement } from "@/features/reimbursements/actions/mutations";
import { listReimbursementBookingChoices } from "@/features/reimbursements/actions/queries";
import type { BookingChoice, ReimbursementActionResult, ReimbursementRequest } from "@/features/reimbursements/schemas/types";
import { dateLabel, euro } from "./format";

type Mode = "correction" | "resubmit" | "withdraw" | "booking" | "unlink" | null;
export function ReviewActionPanel({ request, canReview, busy, setBusy, onSuccess, onEditingChange }: {
  request: ReimbursementRequest; canReview: boolean; busy: boolean; setBusy: (busy: boolean) => void; onSuccess: (message: string) => void; onEditingChange: (editing: boolean) => void;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>(null);
  const [reason, setReason] = useState("");
  const [receipt, setReceipt] = useState<File | null>(null);
  const [amount, setAmount] = useState((request.amountCents / 100).toFixed(2).replace(".", ","));
  const [choices, setChoices] = useState<BookingChoice[] | null>(null);
  const [booking, setBooking] = useState("");
  const [error, setError] = useState("");
  const editable = request.status === "needs_correction" || request.status === "pending";
  function open(next: Mode) { setError(""); setMode(next); onEditingChange(next !== null); }
  async function loadBooking() {
    open("booking"); setChoices(null); setBooking(""); setBusy(true);
    try { setChoices(await listReimbursementBookingChoices(request.id)); }
    catch { setError("Die Buchungen konnten nicht geladen werden."); }
    finally { setBusy(false); }
  }
  async function save(action: () => Promise<ReimbursementActionResult>, notice: string) {
    if (busy) return;
    setBusy(true); setError("");
    try {
      const result = await action();
      if (result.ok) onSuccess(notice); else setError(result.error);
    } catch { setError("Keine Bestätigung erhalten. Prüfe den Antrag vor einem neuen Versuch."); }
    finally { setBusy(false); }
  }
  function draft() {
    // Only the amount and a generic label are handed to the ordinary manual form.
    try {
      sessionStorage.setItem("abi-vault:booking-draft", JSON.stringify({ direction: "expense", amountMinor: String(request.amountCents), title: "Erstattung" }));
      router.push("/dashboard/transactions?action=new");
    } catch { setError("Der Entwurf konnte nicht geöffnet werden. Öffne Buchungen und lege die Ausgabe dort manuell an."); }
  }

  if (mode === null) return <div className="reimb-action-list">
    {request.status === "pending" && canReview && <Button disabled={busy} onClick={() => open("correction")}>Korrektur anfordern</Button>}
    {request.status === "needs_correction" && request.isOwn && <Button variant="primary" disabled={busy} onClick={() => open("resubmit")}>Antrag korrigieren</Button>}
    {editable && request.isOwn && <Button disabled={busy} onClick={() => open("withdraw")}>Antrag zurückziehen</Button>}
    {request.status === "completed" && canReview && (request.transactionId
      ? <div className="ui-field"><span className="ui-label">{request.transactionCurrent ? "Zugeordnete Buchung" : "Zugeordnete Buchung nicht mehr aktiv"}</span>
        <span className="reimb-note">{request.transactionTitle}</span><Button disabled={busy} onClick={() => open("unlink")}>Zuordnung lösen</Button></div>
      : <Button disabled={busy} onClick={loadBooking}>Buchung zuordnen</Button>)}
  </div>;

  return <section className="reimb-action-panel ui-form" aria-label="Antrag bearbeiten">
    {mode === "correction" && <><Field label="Was muss korrigiert werden?" hint="Nur die einreichende Person und die Admins sehen diesen Hinweis.">
      <textarea className="ui-input" rows={3} maxLength={500} value={reason} disabled={busy} onChange={(e) => setReason(e.target.value)} />
    </Field><Button variant="primary" disabled={busy || !reason.trim()} onClick={() => save(() => requestCorrection(request.id, request.revision, reason), "Korrektur angefordert.")}>Korrektur anfordern</Button></>}
    {mode === "resubmit" && <><Field label="Korrigierter Betrag (€)"><input className="ui-input" inputMode="decimal" maxLength={9}
      value={amount} disabled={busy} onChange={(e) => setAmount(e.target.value)} /></Field>
      <div className="ui-field"><span className="ui-label">Beleg ersetzen (optional)</span><ReceiptPicker file={receipt} onChange={setReceipt} maxMiB={4} disabled={busy} />
        <span className="ui-hint">Ohne Ersatz bleibt dein bisheriger Beleg erhalten.</span></div>
      <Button variant="primary" disabled={busy} onClick={() => {
        const payload = new FormData(); payload.set("amount", amount);
        if (receipt) payload.set("receipt", receipt);
        return save(() => resubmitReimbursement(request.id, request.revision, payload), "Dein korrigierter Antrag ist wieder zur Prüfung offen.");
      }}>Erneut einreichen</Button></>}
    {mode === "withdraw" && <><p className="reimb-note">Antrag endgültig zurückziehen? Er zählt dann nicht als erstattet.</p>
      <Button disabled={busy} onClick={() => save(() => withdrawReimbursement(request.id, request.revision), "Dein Antrag wurde zurückgezogen.")}>Endgültig zurückziehen</Button></>}
    {mode === "unlink" && <><p className="reimb-note">Die Zuordnung zu „{request.transactionTitle}“ lösen? Die Buchung und der Erstattungsstatus bleiben unverändert.</p>
      <Button disabled={busy} onClick={() => save(() => unlinkReimbursementBooking(request.id, request.revision), "Zuordnung gelöst.")}>Lösen bestätigen</Button></>}
    {mode === "booking" && <><span className="ui-label">Buchung zuordnen</span><p className="reimb-note">
      Wähle eine bereits gebuchte Ausgabe über {euro(request.amountCents)}. Die Zuordnung löst keine Zahlung aus.</p>
      {choices === null ? (!error && <span role="status">Buchungen werden geladen …</span>) : choices.length > 0
        ? <><Field label="Passende Ausgabe"><SearchSelect value={booking} onChange={setBooking} disabled={busy}
          options={choices.map((t) => ({ value: t.id, label: [t.title, t.booked_at && dateLabel(t.booked_at), euro(t.amount_minor)].filter(Boolean).join(" · ") }))} /></Field>
          <Button variant="primary" disabled={busy || !booking} onClick={() => save(() => linkReimbursementBooking(request.id, request.revision, booking), "Die Ausgabe wurde zugeordnet.")}>Zuordnung bestätigen</Button></>
        : <p className="ui-hint">Keine passende, noch nicht zugeordnete Ausgabe gefunden.</p>}
      {choices !== null && <><Button disabled={busy} onClick={draft}>Neue Ausgabe vorbereiten</Button>
        <span className="ui-hint">Nur Betrag und „Erstattung“ werden übernommen. Speichere die Buchung selbst und ordne sie anschließend hier zu.</span></>}
    </>}
    <FormError message={error} />
    <Button variant="ghost" disabled={busy} onClick={() => open(null)}>Abbrechen</Button>
  </section>;
}

"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Field, FormError, ModalBody, ModalCancel, ModalFooter, ModalHeader, Select } from "@/components/kit";
import { Dialog } from "@/components/ui/dialog";
import { linkContributionBooking, listContributionBookings, releaseContributionBooking, type BookingCandidate } from "@/features/contributions/actions/bookings";
import type { ContributionPayment } from "@/features/contributions/actions/contributions";
import { contributionDate, contributionEuro } from "./shared";

export function BookingDialog({ payment, onClose, onSaved }: {
  payment: ContributionPayment; onClose: () => void; onSaved: () => void;
}) {
  const router = useRouter();
  const linked = payment.booking;
  const [query, setQuery] = useState("");
  const [offset, setOffset] = useState(0);
  const [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState<{ key: string; items: BookingCandidate[]; more: boolean; error?: string } | null>(null);
  const [selectedId, setSelectedId] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const key = JSON.stringify([payment.id, query, offset, refresh]);
  const current = result?.key === key ? result : null;
  const selected = current?.items.find((item) => item.id === selectedId);
  useEffect(() => {
    if (linked) return;
    let active = true;
    const timer = setTimeout(() => {
      void listContributionBookings({ paymentId: payment.id, query, offset }).then((response) => {
        if (!active) return;
        setResult(response.ok ? { key, items: response.items, more: response.hasMore }
          : { key, items: [], more: false, error: response.error });
      }).catch(() => { if (active) setResult({ key, items: [], more: false, error: "Einnahmen konnten nicht geladen werden." }); });
    }, query ? 200 : 0);
    return () => { active = false; clearTimeout(timer); };
  }, [key, linked, payment.id, query, offset]);

  async function save() {
    if (saving || (!linked && !selected)) return;
    setSaving(true); setError("");
    const response = await (linked ? releaseContributionBooking({ linkId: linked.linkId })
      : linkContributionBooking({ paymentId: payment.id, transactionId: selected!.id })).catch(() => null);
    setSaving(false);
    if (!response?.ok) {
      setError(response?.error ?? "Änderung konnte nicht gespeichert werden.");
      setSelectedId(""); setRefresh((n) => n + 1);
      return;
    }
    onSaved();
  }
  function draft() {
    try {
      sessionStorage.setItem("abi-vault:booking-draft", JSON.stringify({ direction: "income", amountMinor: String(payment.amountMinor), title: "Beitrag" }));
      router.push("/dashboard/transactions?action=new");
    } catch { setError("Der Entwurf konnte nicht geöffnet werden. Öffne Transaktionen und erfasse die Einnahme dort manuell."); }
  }
  return <Dialog label={linked ? "Buchungszuordnung prüfen" : "Buchung zuordnen"} onClose={() => { if (!saving) onClose(); }}>
    <ModalHeader title={linked ? "Buchungszuordnung" : "Buchung zuordnen"} description={`${contributionEuro(payment.amountMinor)} · ${contributionDate(payment.paidOn)}`} closeDisabled={saving} />
    <ModalBody className="ui-form">
      {linked ? <>
        <p>Diese Zahlung ist der Einnahme <strong>{linked.title}</strong> zugeordnet.</p>
        <p className="ui-muted">Wenn du die Zuordnung löst, bleiben die erfasste Zahlung und die Buchung unverändert.</p>
      </> : <>
        <p className="ui-muted">Wähle die bereits gebuchte Einnahme. Einer Sammelbuchung kannst du mehrere Beiträge zuordnen, bis der Betrag ausgeschöpft ist.</p>
        <Field label="Einnahme suchen"><input className="ui-input" type="search" maxLength={120} value={query} disabled={saving} placeholder="Buchungstitel oder Kasse" onChange={(e) => { setQuery(e.target.value); setOffset(0); setSelectedId(""); }} /></Field>
        {!current ? <p role="status">Einnahmen werden geladen …</p> : current.error ? (
          <Alert tone="danger" action={<Button size="sm" onClick={() => setRefresh((n) => n + 1)}>Erneut laden</Button>}>{current.error}</Alert>
        ) : current.items.length ? (
          <Field label="Gebuchte Einnahme">
            <Select value={selectedId} disabled={saving} placeholder="Einnahme auswählen" onChange={setSelectedId} options={current.items.map((row) => ({
              value: row.id, label: `${row.title} · ${row.wallet} · ${row.bookedAt ? contributionDate(row.bookedAt) : "Ohne Datum"} · ${contributionEuro(row.remainingMinor)} frei`,
            }))} />
          </Field>
        ) : <p role="status">Keine passende Einnahme mit ausreichend freiem Betrag gefunden.</p>}
        {current && (offset > 0 || current.more) ? <div className="contribution-row-actions">
          <Button size="sm" disabled={saving || offset === 0} onClick={() => { setOffset(offset - 25); setSelectedId(""); }}>Zurück</Button>
          <Button size="sm" disabled={saving || !current.more} onClick={() => { setOffset(offset + 25); setSelectedId(""); }}>Weitere Einnahmen</Button>
        </div> : null}
        {selected ? <p className="ui-hint">Von {contributionEuro(selected.amountMinor)} bleiben nach der Zuordnung {contributionEuro(selected.remainingMinor - payment.amountMinor)} frei.</p> : null}
        {payment.method === "cash" ? <div>
          <Button variant="ghost" disabled={saving} onClick={draft}>Manuelle Einnahme vorbereiten</Button>
          <p className="ui-hint">Nur für eine noch nicht gebuchte Bareinnahme. Prüfe den Entwurf und ordne die gespeicherte Buchung anschließend hier zu.</p>
        </div> : <p className="ui-hint">Noch nicht im Kassenbuch? Gleiche einen Bankeingang zuerst unter Transaktionen ab.</p>}
      </>}
      <FormError message={error} />
    </ModalBody>
    <ModalFooter><ModalCancel disabled={saving} /><Button variant={linked ? "danger" : "primary"} disabled={saving || (!linked && !selected)} onClick={() => { void save(); }}>
      {saving ? "Wird gespeichert …" : linked ? "Zuordnung lösen" : "Buchung zuordnen"}
    </Button></ModalFooter>
  </Dialog>;
}

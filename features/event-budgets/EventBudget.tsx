"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Alert, Button, Card, Field, FormError, List, Metric, Metrics, ModalBody, ModalCancel, ModalFooter, ModalHeader, Row, Section, Select, SkeletonRows } from "@/components/kit";
import { Dialog } from "@/components/ui/dialog";
import { formatEuro } from "@/lib/ledger/format";
import { formatGermanDate } from "@/lib/ui/calendar";
import { findBudgetExpenses, readEventBudget, writeEventBudget } from "./actions";
import { totals, type BudgetCommand, type BudgetLine, type Expense } from "./model";

type Editor = { kind: "event"; previous: string | null } | { kind: "line"; line: BudgetLine | null } |
  { kind: "link"; line: BudgetLine } | { kind: "unlink"; line: BudgetLine; booking: Expense };

export function EventBudget() {
  const [data, setData] = useState<Awaited<ReturnType<typeof readEventBudget>>>();
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState(false);
  const [edit, setEdit] = useState<Editor | null>(null);
  useEffect(() => {
    let active = true;
    readEventBudget().then((result) => { if (active) setData(result); })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [revision]);
  function reload() {
    setError(false); setData(undefined); setRevision((n) => n + 1);
  }
  if (error) return <Card title="Veranstaltungsbudget"><Alert tone="danger">Das Budget konnte nicht geladen werden.</Alert><Button onClick={reload}>Erneut laden</Button></Card>;
  if (!data) return <Card title="Veranstaltungsbudget"><SkeletonRows rows={1} label="Budget wird geladen…" /></Card>;

  const { budget } = data;
  const sum = totals(budget?.lines ?? []);
  return (
    <Section title="Veranstaltungsbudget">
      {!budget ? <Card title="Eine Veranstaltung planen" description="Vergleicht je Kostenposten euer Budget mit den tatsächlich gebuchten Ausgaben."
        actions={<Button onClick={() => setEdit({ kind: "event", previous: null })}>Budget anlegen</Button>} /> :
        <>
          <Card title={budget.title} actions={<Button size="sm" onClick={() => setEdit({ kind: "event", previous: budget.title })}>Umbenennen</Button>}>
            <Metrics>
              <Metric label="Geplant" value={formatEuro(sum.planned)} detail="Summe der Kostenlimits" />
              <Metric label="Zugesagt" value={formatEuro(sum.committed)} detail="Aufträge inkl. bereits bezahlter Beträge" />
              <Metric label="Gebucht" value={formatEuro(sum.actual)} detail="Zugeordnete, gültige Ausgaben" />
            </Metrics>
          </Card>
          <Card title="Kostenposten" actions={<Button onClick={() => setEdit({ kind: "line", line: null })}>Kostenposten anlegen</Button>}>
            {!budget.lines.length ? <p className="ui-muted">Legt zuerst einen Kostenposten an, zum Beispiel „Saalmiete“.</p> :
              budget.lines.map((line) => <details className="ui-values" key={line.id}>
                <summary>{line.label} · {formatEuro(line.actual)} von {formatEuro(line.planned)} gebucht</summary>
                <div className="ui-form">
                  <p className="ui-muted">Zugesagt: {formatEuro(line.committed)}. {BigInt(line.actual) > BigInt(line.planned)
                    ? `Limit um ${formatEuro(BigInt(line.actual) - BigInt(line.planned))} überschritten.`
                    : `Noch ${formatEuro(BigInt(line.planned) - BigInt(line.actual))} bis zum Limit.`}</p>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" onClick={() => setEdit({ kind: "line", line })}>Kostenposten bearbeiten</Button>
                    <Button size="sm" onClick={() => setEdit({ kind: "link", line })}>Ausgabe zuordnen</Button>
                  </div>
                  {!line.bookings.length ? <p className="ui-muted">Keine Ausgabe zugeordnet.</p> :
                    <List>{line.bookings.map((b) => <Row key={b.id} title={b.title}
                      subtitle={b.counts ? (b.date ? formatGermanDate(b.date) : "Gebucht") : "Gelöscht oder korrigiert · zählt nicht mehr"}
                      trailing={formatEuro(b.amount)} actions={<Button size="sm" variant="ghost" aria-label={`Zuordnung von ${b.title} lösen`}
                        onClick={() => setEdit({ kind: "unlink", line, booking: b })}>Lösen</Button>} />)}</List>}
                </div>
              </details>)}
          </Card>
        </>}
      {edit && <BudgetDialog editor={edit} scope={data.organizationId} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); }} />}
    </Section>
  );
}

function BudgetDialog({ editor, scope, onClose, onSaved }: { editor: Editor; scope: string; onClose: () => void; onSaved: () => void }) {
  const line = editor.kind === "line" ? editor.line : null;
  const [name, setName] = useState(editor.kind === "event" ? editor.previous ?? "" : line?.label ?? "");
  const [planned, setPlanned] = useState(line ? formatEuro(line.planned, { symbol: false }) : "");
  const [committed, setCommitted] = useState(line ? formatEuro(line.committed, { symbol: false }) : "0,00");
  const [search, setSearch] = useState("");
  const [options, setOptions] = useState<Expense[] | null>(null);
  const [searchError, setSearchError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [bookingId, setBookingId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (editor.kind !== "link") return;
    let active = true;
    const timer = setTimeout(() => {
      findBudgetExpenses(scope, search).then((list) => { if (active) setOptions(list); })
        .catch(() => { if (active) setSearchError(true); });
    }, 180);
    return () => { active = false; clearTimeout(timer); };
  }, [editor.kind, scope, search, attempt]);

  const title = editor.kind === "event" ? editor.previous ? "Veranstaltung umbenennen" : "Veranstaltungsbudget anlegen"
    : editor.kind === "line" ? line ? "Kostenposten bearbeiten" : "Kostenposten anlegen"
    : editor.kind === "link" ? "Ausgabe zuordnen" : "Zuordnung lösen";
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const cmd: BudgetCommand = editor.kind === "event" ? { type: "event", title: name, previous: editor.previous }
      : editor.kind === "line" ? { type: "line", label: name, planned, committed, previous: line && { id: line.id, label: line.label, planned: line.planned, committed: line.committed } }
      : { type: editor.kind, lineId: editor.line.id, bookingId: editor.kind === "unlink" ? editor.booking.id : bookingId };
    setBusy(true); setError("");
    try {
      const result = await writeEventBudget(scope, cmd);
      if (result.ok) { onSaved(); return; }
      setError(result.message ?? "Änderung nicht gespeichert.");
    } catch { setError("Änderung nicht bestätigt. Bitte lade den aktuellen Stand neu."); }
    setBusy(false);
  }
  return <Dialog dialogClassName="finance-dialog" label={title} onClose={onClose}>
    <ModalHeader title={title} closeDisabled={busy} />
    <form onSubmit={submit}>
      <ModalBody className="ui-form">
        {(editor.kind === "event" || editor.kind === "line") && <Field label={editor.kind === "event" ? "Veranstaltungsname" : "Kostenposten"}>
          <input required className="ui-input" value={name} onChange={(e) => setName(e.target.value)} maxLength={editor.kind === "event" ? 100 : 80} />
        </Field>}
        {editor.kind === "line" && <>
          <Field label="Kostenlimit (€)"><input required inputMode="decimal" className="ui-input" value={planned} onChange={(e) => setPlanned(e.target.value)} /></Field>
          <Field label="Verbindlich zugesagt (€)" hint="Gesamtwert eurer Aufträge, auch wenn sie schon bezahlt sind. Diesen Wert pflegt ihr selbst; er wird nicht zu den Buchungen addiert.">
            <input required inputMode="decimal" className="ui-input" value={committed} onChange={(e) => setCommitted(e.target.value)} />
          </Field>
        </>}
        {editor.kind === "link" && <>
          <Field label="Buchungstitel suchen" hint="Die letzten 50 Treffer, auch aus älteren Monaten."><input className="ui-input" value={search} maxLength={100}
            onChange={(e) => { setSearch(e.target.value); setOptions(null); setBookingId(""); setSearchError(false); }} /></Field>
          {searchError ? <><Alert tone="danger">Ausgaben konnten nicht geladen werden.</Alert><Button onClick={() => { setSearchError(false); setAttempt((n) => n+1); }}>Erneut suchen</Button></> :
            options === null ? <SkeletonRows rows={1} label="Ausgaben werden geladen…" /> : !options.length ? <p className="ui-muted">Keine passende, noch nicht zugeordnete Ausgabe.</p> :
            <Field label="Gebuchte Ausgabe"><Select value={bookingId} onChange={setBookingId} placeholder="Ausgabe wählen" options={options.map((b) => ({
              value: b.id, label: [b.title, b.date && formatGermanDate(b.date), formatEuro(b.amount)].filter(Boolean).join(" · "),
            }))} /></Field>}
          <p className="ui-muted">Der gesamte Betrag zählt für „{editor.line.label}“. Die Buchung bleibt unverändert.</p>
        </>}
        {editor.kind === "unlink" && <p>„{editor.booking.title}“ nicht mehr für „{editor.line.label}“ zählen? Die Buchung selbst bleibt erhalten.</p>}
        <FormError message={error} />
      </ModalBody>
      <ModalFooter><ModalCancel disabled={busy} /><Button type="submit" variant="primary" disabled={busy || (editor.kind === "link" && !bookingId)}>
        {busy ? "Wird gespeichert …" : editor.kind === "link" ? "Zuordnen" : editor.kind === "unlink" ? "Zuordnung lösen" : "Speichern"}
      </Button></ModalFooter>
    </form>
  </Dialog>;
}

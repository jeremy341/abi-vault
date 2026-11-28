"use client";

import { useState } from "react";
import { Download, Printer, RotateCcw } from "lucide-react";
import { Alert, Badge, Button, Card, EmptyState, Field, Page, Select, Section } from "@/components/kit";
import { LoadingStatus } from "@/components/ui/loading-state";
import { formatEuro } from "@/lib/ledger/format";
import { exportKassenberichtCsv, getKassenbericht } from "@/features/finance/report/actions";
import type { KassenberichtResult, ReportOpenItem } from "@/features/finance/report/types";

const monthFormatter = new Intl.DateTimeFormat("de-DE", { month: "long", timeZone: "Europe/Berlin" });
const dateFormatter = new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Berlin" });
const dateTimeFormatter = new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Berlin" });

const errorText = {
  FORBIDDEN: "Für diesen Bericht fehlt die Berechtigung.",
  DATABASE_ERROR: "Der Kassenbericht konnte nicht geladen werden.",
  INVALID_PERIOD: "Bitte wähle einen gültigen Zeitraum aus.",
  PERIOD_NOT_FOUND: "Der ausgewählte Zeitraum ist nicht verfügbar.",
} as const;

function monthName(month: number) {
  return monthFormatter.format(new Date(Date.UTC(2024, month - 1, 15)));
}

function formatDate(value: string | null) {
  if (!value) return "–";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00.000Z`) : new Date(value);
  return Number.isNaN(date.valueOf()) ? "–" : dateFormatter.format(date);
}

function formatDateTime(value: string | null) {
  if (!value) return "–";
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? "–" : dateTimeFormatter.format(date);
}

function periodLabel(year: number, month: number) {
  return `${monthName(month)} ${year}`;
}

function bookingAmount(type: "income" | "expense" | "transfer", amountMinor: string) {
  const amount = BigInt(amountMinor);
  if (type === "expense") return formatEuro(-amount);
  if (type === "income") return `+${formatEuro(amount)}`;
  return formatEuro(amount);
}

function openItemLabel(item: ReportOpenItem) {
  if (item.kind === "pending-receipt") return "Beleg zu prüfen";
  if (item.kind === "missing-receipt") return "Beleg fehlt";
  if (item.kind === "invalid-receipt") return "Ungültiger Beleg";
  return "Beleg nicht zugeordnet";
}

function openItemTone(item: ReportOpenItem["kind"]) {
  return item === "missing-receipt" || item === "invalid-receipt" ? "danger" : "warning";
}

function downloadFile(filename: string, content: string) {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function Kassenbericht({ initialResult }: { initialResult: KassenberichtResult }) {
  const [result, setResult] = useState(initialResult);
  const [year, setYear] = useState(String(initialResult.ok ? initialResult.report.period.year : new Date().getFullYear()));
  const [month, setMonth] = useState(String(initialResult.ok ? initialResult.report.period.month : new Date().getMonth() + 1));
  const [loading, setLoading] = useState(false);
  const [csvLoading, setCsvLoading] = useState(false);
  const [csvError, setCsvError] = useState("");
  const [error, setError] = useState(initialResult.ok ? "" : errorText[initialResult.error]);
  const report = result.ok ? result.report : null;
  const yearOptions = (result.ok ? [...new Set(result.periods.map((period) => period.year))] : [Number(year)])
    .sort((left, right) => right - left)
    .map((value) => ({ value: String(value), label: String(value) }));
  const monthOptions = Array.from({ length: 12 }, (_, index) => ({ value: String(index + 1), label: monthName(index + 1) }));

  async function reloadReport() {
    setLoading(true);
    setCsvError("");
    try {
      const next = await getKassenbericht({ year: Number(year), month: Number(month) });
      setResult(next);
      setError(next.ok ? "" : errorText[next.error]);
    } catch {
      setError(errorText.DATABASE_ERROR);
    } finally {
      setLoading(false);
    }
  }

  async function downloadCsv() {
    setCsvLoading(true);
    setCsvError("");
    try {
      const csv = await exportKassenberichtCsv({ year: Number(year), month: Number(month) });
      if (!csv.ok) {
        setCsvError(errorText[csv.error]);
        return;
      }
      downloadFile(csv.filename, csv.content);
    } catch {
      setCsvError("Die CSV-Datei konnte nicht erstellt werden.");
    } finally {
      setCsvLoading(false);
    }
  }

  return (
    <Page
      title="Kassenbericht"
      eyebrow="Berichte"
      description="Druckfertige Übersicht für Schule und Kassenprüfung."
      className="kassenbericht"
      aria-busy={loading || csvLoading}
      actions={(
        <div className="kassenbericht__actions">
          <Button variant="primary" onClick={() => window.print()} disabled={!report || loading}>
            <Printer aria-hidden="true" /> Drucken oder als PDF speichern
          </Button>
          <Button onClick={() => { void downloadCsv(); }} disabled={!report || loading || csvLoading}>
            <Download aria-hidden="true" /> Buchungen als CSV
          </Button>
        </div>
      )}
    >
      <LoadingStatus loading={loading} label="Kassenbericht wird geladen…" />
      {error ? (
        <Alert tone="danger" action={<Button size="sm" onClick={() => { void reloadReport(); }}><RotateCcw aria-hidden="true" /> Erneut laden</Button>}>
          {error}
        </Alert>
      ) : null}
      {csvError ? <Alert tone="danger">{csvError}</Alert> : null}

      <Card title="Zeitraum auswählen" className="kassenbericht__period-selector">
        <div className="kassenbericht__period-controls">
          <Field label="Jahr">
            <Select value={year} onChange={setYear} options={yearOptions} aria-label="Jahr" />
          </Field>
          <Field label="Monat">
            <Select value={month} onChange={setMonth} options={monthOptions} aria-label="Monat" />
          </Field>
          <Button variant="secondary" onClick={() => { void reloadReport(); }} disabled={loading}>
            Zeitraum anzeigen
          </Button>
        </div>
      </Card>

      {report ? (
        <>
          <section className="kassenbericht__print-heading" aria-label="Berichtskopf">
            <p className="kassenbericht__class-name">{report.className}</p>
            <h2>Kassenbericht · {periodLabel(report.period.year, report.period.month)}</h2>
            <p>Erstellt am {formatDateTime(report.generatedAt)} von {report.generatedBy}</p>
          </section>

          {report.period.status === "open" ? (
            <Alert tone="warning" className="kassenbericht__period-status">
              <strong>Vorläufig, Zeitraum noch offen.</strong> Dieser Bericht ist eine Momentaufnahme und kann sich bis zum Sperren des Zeitraums ändern.
            </Alert>
          ) : (
            <Alert className="kassenbericht__period-status">
              <strong>Zeitraum gesperrt.</strong> {report.period.lockedBy ? `Gesperrt von ${report.period.lockedBy}` : "Keine sperrende Person hinterlegt"} · {formatDateTime(report.period.lockedAt)}
              {report.period.lockReason ? ` · ${report.period.lockReason}` : ""}
            </Alert>
          )}

          <Section title="Kassenbewegungen" count={`${report.registers.length} ${report.registers.length === 1 ? "Kasse" : "Kassen"}`} className="kassenbericht__section">
            {report.registers.length ? (
              <div className="kassenbericht__table-wrap">
                <table className="kassenbericht__table kassenbericht__register-table">
                  <caption className="sr-only">Eröffnungsbestand, Bewegungen und Schlussbestand je Kasse</caption>
                  <thead><tr>
                    <th scope="col">Kasse</th><th scope="col" data-align="end">Eröffnung</th><th scope="col" data-align="end">Einnahmen</th>
                    <th scope="col" data-align="end">Ausgaben</th><th scope="col" data-align="end">Überträge rein</th><th scope="col" data-align="end">Überträge raus</th><th scope="col" data-align="end">Schluss</th>
                  </tr></thead>
                  <tbody>{report.registers.map((register) => <tr key={register.id}>
                    <th scope="row" data-label="Kasse">{register.name}</th>
                    <td data-label="Eröffnung" data-align="end">{formatEuro(register.openingMinor)}</td>
                    <td data-label="Einnahmen" data-align="end">{formatEuro(register.incomeMinor)}</td>
                    <td data-label="Ausgaben" data-align="end">{formatEuro(register.expensesMinor)}</td>
                    <td data-label="Überträge rein" data-align="end">{formatEuro(register.transfersInMinor)}</td>
                    <td data-label="Überträge raus" data-align="end">{formatEuro(register.transfersOutMinor)}</td>
                    <td data-label="Schluss" data-align="end"><strong>{formatEuro(register.closingMinor)}</strong></td>
                  </tr>)}</tbody>
                </table>
              </div>
            ) : <EmptyState size="sm" title="Keine aktive Kasse" description="Für diesen Zeitraum ist keine aktive Kasse vorhanden." />}
          </Section>

          <Section title="Summen nach Kategorie" className="kassenbericht__section">
            {report.categoryTotals.length ? (
              <div className="kassenbericht__table-wrap">
                <table className="kassenbericht__table kassenbericht__category-table">
                  <caption className="sr-only">Gebuchte Beträge gruppiert nach Kategorie und Art</caption>
                  <thead><tr><th scope="col">Art</th><th scope="col">Kategorie</th><th scope="col" data-align="end">Betrag</th></tr></thead>
                  <tbody>{report.categoryTotals.map((total) => <tr key={`${total.type}-${total.category}`}>
                    <td data-label="Art">{total.type === "income" ? "Einnahme" : total.type === "expense" ? "Ausgabe" : "Übertrag"}</td>
                    <td data-label="Kategorie">{total.category}</td>
                    <td data-label="Betrag" data-align="end">{formatEuro(total.amountMinor)}</td>
                  </tr>)}</tbody>
                </table>
              </div>
            ) : <EmptyState size="sm" title="Keine Buchungen nach Kategorie" />}
          </Section>

          <Section title="Buchungen" count={report.bookings.length} className="kassenbericht__section">
            {report.bookings.length ? (
              <div className="kassenbericht__table-wrap">
                <table className="kassenbericht__table kassenbericht__bookings-table">
                  <caption className="sr-only">Alle wirksamen Buchungen des Zeitraums einschließlich Belegstatus</caption>
                  <thead><tr>
                    <th scope="col">Datum</th><th scope="col">Titel</th><th scope="col">Kategorie</th><th scope="col">Kasse</th>
                    <th scope="col" data-align="end">Betrag</th><th scope="col">Gebucht von</th><th scope="col">Belegstatus</th>
                  </tr></thead>
                  <tbody>{report.bookings.map((booking) => <tr key={booking.id}>
                    <td data-label="Datum">{formatDate(booking.date)}</td>
                    <th scope="row" data-label="Titel"><span className="kassenbericht__booking-title">{booking.title}</span></th>
                    <td data-label="Kategorie">{booking.category}</td>
                    <td data-label="Kasse">{booking.register}</td>
                    <td data-label="Betrag" data-align="end" className="kassenbericht__amount">{bookingAmount(booking.type, booking.amountMinor)}</td>
                    <td data-label="Gebucht von">{booking.bookedBy}</td>
                    <td data-label="Belegstatus"><span className="kassenbericht__receipt-status" data-status={booking.receiptStatus}>{booking.receiptStatus}</span></td>
                  </tr>)}</tbody>
                </table>
              </div>
            ) : <EmptyState size="sm" title="Keine Buchungen in diesem Zeitraum" description="Sobald Buchungen erfasst wurden, erscheinen sie hier vollständig und prüfbar." />}
          </Section>

          <Section title="Kassenstürze" count={report.cashCounts.length} className="kassenbericht__section">
            {report.cashCounts.length ? (
              <div className="kassenbericht__table-wrap">
                <table className="kassenbericht__table kassenbericht__counts-table">
                  <caption className="sr-only">Gezählter Bestand, Buchbestand und Differenz der Kassenstürze</caption>
                  <thead><tr><th scope="col">Zeitpunkt</th><th scope="col">Kasse</th><th scope="col" data-align="end">Gezählt</th><th scope="col" data-align="end">Buch</th><th scope="col" data-align="end">Differenz</th><th scope="col">Erfasst von</th><th scope="col">Bestätigung</th></tr></thead>
                  <tbody>{report.cashCounts.map((count) => <tr key={count.id}>
                    <td data-label="Zeitpunkt">{formatDateTime(count.createdAt)}</td>
                    <th scope="row" data-label="Kasse">{count.register}</th>
                    <td data-label="Gezählt" data-align="end">{formatEuro(count.countedMinor)}</td>
                    <td data-label="Buch" data-align="end">{formatEuro(count.bookMinor)}</td>
                    <td data-label="Differenz" data-align="end"><strong>{formatEuro(count.differenceMinor)}</strong></td>
                    <td data-label="Erfasst von">{count.countedBy}</td>
                    <td data-label="Bestätigung">{report.cashCountConfirmationAvailable ? count.confirmedBy ? `Bestätigt von ${count.confirmedBy}` : "Noch nicht bestätigt" : "Angaben noch nicht verfügbar"}</td>
                  </tr>)}</tbody>
                </table>
                {!report.cashCountConfirmationAvailable ? <p className="kassenbericht__note">Bestätigungsangaben erscheinen, sobald die Spalte „confirmed_by“ in der Datenbank bereitsteht.</p> : null}
              </div>
            ) : <EmptyState size="sm" title="Keine Kassenstürze in diesem Zeitraum" />}
          </Section>

          <Section title="Offene Punkte" count={report.openItems.length} className="kassenbericht__section">
            {report.openItems.length ? (
              <ul className="kassenbericht__open-list">
                {report.openItems.map((item) => <li key={`${item.kind}-${item.id}`}>
                  <Badge tone={openItemTone(item.kind)}>{openItemLabel(item)}</Badge>
                  <div className="kassenbericht__open-copy">
                    <strong>{item.title}</strong>
                    <span>{item.detail}</span>
                    <small>{formatDate(item.date)} · {item.register}{item.amountMinor === null ? "" : ` · ${formatEuro(item.amountMinor)}`}</small>
                  </div>
                </li>)}
              </ul>
            ) : <EmptyState size="sm" title="Keine offenen Belegpunkte" description="Für diesen Zeitraum sind keine ausstehenden oder fehlenden Belege vermerkt." />}
          </Section>

          <section className="kassenbericht__signatures" aria-label="Unterschriften">
            <div><span className="kassenbericht__signature-line" /><strong>Kassenwart</strong><span>Datum: ____ . ____ . ________</span></div>
            <div><span className="kassenbericht__signature-line" /><strong>Kassenprüfer</strong><span>Datum: ____ . ____ . ________</span></div>
          </section>

          <footer className="kassenbericht__checksum">
            <p><strong>Prüfsumme SHA-256</strong> <span>·</span> <code title={report.checksum}>{report.checksum.slice(0, 16)}…</code></p>
            <details>
              <summary>Vollständige Prüfsumme anzeigen</summary>
              <code className="kassenbericht__checksum-full">{report.checksum}</code>
            </details>
            <code className="kassenbericht__checksum-print">{report.checksum}</code>
            <p>Die Prüfsumme belegt ausschließlich, dass die gedruckten Berichtsdaten zum Erstellungszeitpunkt den in Abi Vault angezeigten Daten entsprechen.</p>
          </footer>
        </>
      ) : (
        <EmptyState title="Kassenbericht nicht verfügbar" description="Lade den Zeitraum erneut oder wende dich an die Finanzverantwortlichen." />
      )}
    </Page>
  );
}

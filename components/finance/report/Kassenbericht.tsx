"use client";

import { useRef, useState, type ReactNode } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Download, Printer, RotateCcw } from "lucide-react";
import { Alert, Badge, Button, ButtonLink, EmptyState, Page, Select, Section } from "@/components/kit";
import { LoadingStatus } from "@/components/ui/loading-state";
import { formatEuro } from "@/lib/ledger/format";
import { exportKassenberichtCsv, getKassenbericht } from "@/features/finance/report/actions";
import type { KassenberichtResult, ReportOpenItem, ReportRegister } from "@/features/finance/report/types";
import { currentBerlinMonth, previousMonth, shiftMonth, sumRegisters, type YearMonth } from "@/features/reports/month";
import { downloadCsv as saveCsv } from "@/features/reports/download";

const monthFormatter = new Intl.DateTimeFormat("de-DE", { month: "long", timeZone: "Europe/Berlin" });
const dateFormatter = new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Berlin" });
const dateTimeFormatter = new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Berlin" });

const errorText = {
  FORBIDDEN: "Für diesen Bericht fehlt die Berechtigung.",
  DATABASE_ERROR: "Der Kassenbericht konnte nicht geladen werden.",
  INVALID_PERIOD: "Bitte wähle einen gültigen Monat aus.",
  PERIOD_NOT_FOUND: "Dieser Monat ist nicht verfügbar.",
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

type SectionKey = "registers" | "categories" | "bookings" | "counts" | "open";

const sectionId = (key: SectionKey) => `kassenbericht-${key}`;

/**
 * One part of the report. On screen its heading folds it away; the printed report always
 * holds every part, because only a screen rule hides a folded body.
 */
function ReportSection({ id, title, count, open, onToggle, children }: {
  id: SectionKey;
  title: string;
  count?: ReactNode;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <div id={sectionId(id)} className="kassenbericht__anchor">
      <Section
        className="kassenbericht__section"
        title={(
          <button type="button" className="kassenbericht__toggle" aria-expanded={open} aria-controls={`${sectionId(id)}-body`} onClick={onToggle}>
            <ChevronDown aria-hidden="true" />
            {title}
            {count !== undefined ? <span className="kassenbericht__count">{count}</span> : null}
          </button>
        )}
      >
        <div id={`${sectionId(id)}-body`} className="kassenbericht__body" data-folded={!open || undefined}>
          {children}
        </div>
      </Section>
    </div>
  );
}

function RegisterRow({ label, register }: { label: string; register: Omit<ReportRegister, "id" | "name"> }) {
  return (
    <tr>
      <th scope="row" data-label="Kasse">{label}</th>
      <td data-label="Eröffnung" data-align="end">{formatEuro(register.openingMinor)}</td>
      <td data-label="Einnahmen" data-align="end">{formatEuro(register.incomeMinor)}</td>
      <td data-label="Ausgaben" data-align="end">{formatEuro(register.expensesMinor)}</td>
      <td data-label="Überträge rein" data-align="end">{formatEuro(register.transfersInMinor)}</td>
      <td data-label="Überträge raus" data-align="end">{formatEuro(register.transfersOutMinor)}</td>
      <td data-label="Schluss" data-align="end"><strong>{formatEuro(register.closingMinor)}</strong></td>
    </tr>
  );
}

const ALL_OPEN: Record<SectionKey, boolean> = { registers: true, categories: true, bookings: true, counts: true, open: true };

export function Kassenbericht({ initialResult }: { initialResult: KassenberichtResult }) {
  const [result, setResult] = useState(initialResult);
  const [selected, setSelected] = useState<YearMonth>(() => (initialResult.ok ? initialResult.report.period : currentBerlinMonth()));
  const [loading, setLoading] = useState(false);
  const [csvLoading, setCsvLoading] = useState(false);
  const [csvError, setCsvError] = useState("");
  const [error, setError] = useState(initialResult.ok ? "" : errorText[initialResult.error]);
  const [openSections, setOpenSections] = useState(ALL_OPEN);
  /* Only the answer to the latest choice counts. */
  const request = useRef(0);
  const report = result.ok ? result.report : null;
  const today = currentBerlinMonth();
  const years = new Set([today.year, selected.year, ...(result.ok ? result.periods.map((period) => period.year) : [])]);
  const yearOptions = [...years].sort((left, right) => right - left).map((value) => ({ value: String(value), label: String(value) }));
  const monthOptions = Array.from({ length: 12 }, (_, index) => ({ value: String(index + 1), label: monthName(index + 1) }));
  const quick = [
    { label: "Dieser Monat", value: today },
    { label: "Vormonat", value: previousMonth(today) },
  ];
  const isSelected = (value: YearMonth) => value.year === selected.year && value.month === selected.month;
  const atLatest = selected.year > today.year || (selected.year === today.year && selected.month >= today.month);

  async function show(next: YearMonth) {
    const ticket = ++request.current;
    setSelected({ year: next.year, month: next.month });
    setLoading(true);
    setCsvError("");
    try {
      const answer = await getKassenbericht({ year: next.year, month: next.month });
      if (ticket !== request.current) return;
      if (answer.ok) setResult(answer);
      setError(answer.ok ? "" : errorText[answer.error]);
    } catch {
      if (ticket === request.current) setError(errorText.DATABASE_ERROR);
    } finally {
      if (ticket === request.current) setLoading(false);
    }
  }

  async function downloadReportCsv() {
    if (!report) return;
    setCsvLoading(true);
    setCsvError("");
    try {
      const csv = await exportKassenberichtCsv({ year: report.period.year, month: report.period.month });
      if (!csv.ok) {
        setCsvError(errorText[csv.error]);
        return;
      }
      saveCsv(csv.filename, csv.content);
    } catch {
      setCsvError("Die CSV-Datei konnte nicht erstellt werden.");
    } finally {
      setCsvLoading(false);
    }
  }

  function toggle(key: SectionKey) {
    setOpenSections((current) => ({ ...current, [key]: !current[key] }));
  }

  function jump(key: SectionKey) {
    setOpenSections((current) => ({ ...current, [key]: true }));
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.requestAnimationFrame(() => document.getElementById(sectionId(key))?.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" }));
  }

  const anyOpen = Object.values(openSections).some(Boolean);
  const contents: Array<{ key: SectionKey; label: string; count?: number }> = report ? [
    { key: "registers", label: "Kassen", count: report.registers.length },
    { key: "categories", label: "Kategorien" },
    { key: "bookings", label: "Buchungen", count: report.bookings.length },
    { key: "counts", label: "Kassenstürze", count: report.cashCounts.length },
    { key: "open", label: "Offene Punkte", count: report.openItems.length },
  ] : [];

  return (
    <Page
      title="Kassenbericht"
      description="Der Monatsbericht aller Kassen. Du kannst ihn drucken oder als PDF speichern, für die Schule und die Kassenprüfung."
      className="kassenbericht"
      aria-busy={loading || csvLoading}
      actions={(
        <div className="kassenbericht__actions">
          <Button variant="primary" onClick={() => window.print()} disabled={!report || loading}>
            <Printer aria-hidden="true" /> Drucken oder als PDF speichern
          </Button>
          <Button onClick={() => { void downloadReportCsv(); }} disabled={!report || loading || csvLoading}>
            <Download aria-hidden="true" /> Buchungen als CSV
          </Button>
        </div>
      )}
    >
      <LoadingStatus loading={loading} label="Kassenbericht wird geladen…" />
      {error ? (
        <Alert tone="danger" action={<Button size="sm" onClick={() => { void show(selected); }}><RotateCcw aria-hidden="true" /> Erneut laden</Button>}>
          {error}
        </Alert>
      ) : null}
      {csvError ? <Alert tone="danger">{csvError}</Alert> : null}

      <div className="kassenbericht__period" role="group" aria-label="Monat">
        <div className="kassenbericht__stepper">
          <Button iconOnly aria-label="Voriger Monat" onClick={() => { void show(shiftMonth(selected, -1)); }}><ChevronLeft aria-hidden="true" /></Button>
          <div className="kassenbericht__month">
            <Select value={String(selected.month)} onChange={(value) => { void show({ ...selected, month: Number(value) }); }} options={monthOptions} aria-label="Monat" />
          </div>
          <div className="kassenbericht__year">
            <Select value={String(selected.year)} onChange={(value) => { void show({ ...selected, year: Number(value) }); }} options={yearOptions} aria-label="Jahr" />
          </div>
          <Button iconOnly aria-label="Nächster Monat" disabled={atLatest} onClick={() => { void show(shiftMonth(selected, 1)); }}><ChevronRight aria-hidden="true" /></Button>
        </div>
        <div className="ui-chips">
          {quick.map((item) => (
            <button type="button" key={item.label} aria-pressed={isSelected(item.value)} onClick={() => { void show(item.value); }}>{item.label}</button>
          ))}
        </div>
      </div>

      {report ? (
        <>
          <section className="kassenbericht__print-heading" aria-label="Berichtskopf">
            <p className="kassenbericht__class-name">{report.className}</p>
            <h2>Kassenbericht · {periodLabel(report.period.year, report.period.month)}</h2>
            <p>Erstellt am {formatDateTime(report.generatedAt)} von {report.generatedBy}</p>
          </section>

          {report.period.status === "open" ? (
            <Alert tone="warning" className="ui-alert kassenbericht__period-status">
              <strong>Vorläufig: Der Monat ist noch nicht abgeschlossen.</strong> Der Bericht zeigt den Stand von jetzt. Er kann sich noch ändern, bis der Monat abgeschlossen wird.
            </Alert>
          ) : (
            <Alert className="ui-alert kassenbericht__period-status">
              <strong>Monat abgeschlossen.</strong> {report.period.lockedBy ? `Abgeschlossen von ${report.period.lockedBy}` : "Es ist keine Person hinterlegt, die abgeschlossen hat"} · {formatDateTime(report.period.lockedAt)}
              {report.period.lockReason ? ` · ${report.period.lockReason}` : ""}
            </Alert>
          )}

          <nav className="kassenbericht__contents" aria-label="Inhalt des Berichts">
            <ul>
              {contents.map((item) => (
                <li key={item.key}>
                  <button type="button" onClick={() => jump(item.key)}>
                    {item.label}
                    {item.count !== undefined ? <span>{item.count}</span> : null}
                  </button>
                </li>
              ))}
              <li>
                <button type="button" data-quiet="true" onClick={() => setOpenSections(Object.fromEntries(contents.map((item) => [item.key, !anyOpen])) as Record<SectionKey, boolean>)}>
                  {anyOpen ? "Alle einklappen" : "Alle ausklappen"}
                </button>
              </li>
            </ul>
          </nav>

          <ReportSection id="registers" title="Kassenbewegungen" count={`${report.registers.length} ${report.registers.length === 1 ? "Kasse" : "Kassen"}`} open={openSections.registers} onToggle={() => toggle("registers")}>
            {report.registers.length ? (
              <div className="kassenbericht__table-wrap">
                <table className="kassenbericht__table kassenbericht__register-table">
                  <caption className="sr-only">Eröffnungsbestand, Bewegungen und Schlussbestand je Kasse</caption>
                  <thead><tr>
                    <th scope="col">Kasse</th><th scope="col" data-align="end">Eröffnung</th><th scope="col" data-align="end">Einnahmen</th>
                    <th scope="col" data-align="end">Ausgaben</th><th scope="col" data-align="end">Überträge rein</th><th scope="col" data-align="end">Überträge raus</th><th scope="col" data-align="end">Schluss</th>
                  </tr></thead>
                  <tbody>
                    {report.registers.map((register) => <RegisterRow key={register.id} label={register.name} register={register} />)}
                    {report.registers.length > 1 ? <RegisterRow label="Alle Kassen" register={sumRegisters(report.registers)} /> : null}
                  </tbody>
                </table>
              </div>
            ) : <EmptyState size="sm" title="Keine aktive Kasse" description="Lege unter Kassen eine Kasse an, dann erscheinen hier ihre Bewegungen." action={<ButtonLink size="sm" href="/dashboard/funds">Zu den Kassen</ButtonLink>} />}
          </ReportSection>

          <ReportSection id="categories" title="Summen nach Kategorie" open={openSections.categories} onToggle={() => toggle("categories")}>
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
          </ReportSection>

          <ReportSection id="bookings" title="Buchungen" count={report.bookings.length} open={openSections.bookings} onToggle={() => toggle("bookings")}>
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
            ) : <EmptyState size="sm" title="Keine Buchungen in diesem Zeitraum" description="Wähle oben einen anderen Monat oder erfasse eine Buchung." action={<ButtonLink size="sm" href="/dashboard/transactions">Zu den Transaktionen</ButtonLink>} />}
          </ReportSection>

          <ReportSection id="counts" title="Kassenstürze" count={report.cashCounts.length} open={openSections.counts} onToggle={() => toggle("counts")}>
            {report.cashCounts.length ? (
              <div className="kassenbericht__table-wrap">
                <table className="kassenbericht__table kassenbericht__counts-table">
                  <caption className="sr-only">Gezähltes Bargeld, Betrag laut Buchungen und Differenz der Kassenstürze</caption>
                  <thead><tr><th scope="col">Zeitpunkt</th><th scope="col">Kasse</th><th scope="col" data-align="end">Gezählt</th><th scope="col" data-align="end">Laut Buchung</th><th scope="col" data-align="end">Differenz</th><th scope="col">Erfasst von</th><th scope="col">Bestätigung</th></tr></thead>
                  <tbody>{report.cashCounts.map((count) => <tr key={count.id}>
                    <td data-label="Zeitpunkt">{formatDateTime(count.createdAt)}</td>
                    <th scope="row" data-label="Kasse">{count.register}</th>
                    <td data-label="Gezählt" data-align="end">{formatEuro(count.countedMinor)}</td>
                    <td data-label="Laut Buchung" data-align="end">{formatEuro(count.bookMinor)}</td>
                    <td data-label="Differenz" data-align="end"><strong>{formatEuro(count.differenceMinor)}</strong></td>
                    <td data-label="Erfasst von">{count.countedBy}</td>
                    <td data-label="Bestätigung">{report.cashCountConfirmationAvailable ? count.confirmedBy ? `Bestätigt von ${count.confirmedBy}` : "Noch nicht bestätigt" : "Nicht verfügbar"}</td>
                  </tr>)}</tbody>
                </table>
              </div>
            ) : <EmptyState size="sm" title="Keine Kassenstürze in diesem Zeitraum" description="Beim Kassensturz zählt ihr das Bargeld in der Kasse nach. Zählt eine Kasse unter Kassen, dann steht das Ergebnis hier." action={<ButtonLink size="sm" href="/dashboard/funds">Zu den Kassen</ButtonLink>} />}
          </ReportSection>

          <ReportSection id="open" title="Offene Punkte" count={report.openItems.length} open={openSections.open} onToggle={() => toggle("open")}>
            {report.openItems.length ? (
              <>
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
                <div className="kassenbericht__next"><ButtonLink size="sm" href="/dashboard/receipts">Zu den Belegen</ButtonLink></div>
              </>
            ) : <EmptyState size="sm" title="Keine offenen Belegpunkte" description="Für diesen Zeitraum sind keine ausstehenden oder fehlenden Belege vermerkt." />}
          </ReportSection>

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

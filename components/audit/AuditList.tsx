"use client";

import { ChevronDown, Download, Rows3, Search, SlidersHorizontal, Table2, X } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { Alert, Button, Card, DateField, EmptyState, Facts, Field, List, Row, Select, Status, type Tone } from "@/components/kit";
import { buildAuditCsv } from "@/features/audit/csv";
import { filterAuditRows, groupByDay } from "@/features/audit/filter";
import { applyQuickFilters, QUICK_MINE, relativeDayLabel, type QuickChip } from "@/features/audit/quick";
import { downloadCsv } from "./download";

export type AuditListRow = {
  id: string;
  date: string;
  kind: string;
  person: string;
  extra?: string;
  findings?: ReadonlyArray<string>;
  /** Every column, in the order of the headers. Search, details and the export read these. */
  cells: ReadonlyArray<string>;
  title: string;
  subtitle: string;
  amount?: { text: string; incoming?: boolean };
  status?: { label: string; tone?: Tone };
};

const ALL = "__all__";
const FIRST = 40;
const MORE = 80;
const number = (value: number) => value.toLocaleString("de-DE");
const sorted = (values: ReadonlyArray<string>) => [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, "de"));

export function AuditList({
  label,
  noun,
  headers,
  rowHeader,
  numericColumns = [],
  rows,
  quick,
  initialQuick,
  today,
  viewer,
  kindLabel,
  extraLabel,
  emptyTitle,
  emptyDescription,
  csvName,
  capped = false,
  incomplete = false,
}: {
  label: string;
  /** What is counted: "Buchungen". */
  noun: string;
  headers: ReadonlyArray<string>;
  rowHeader: string;
  numericColumns?: ReadonlyArray<string>;
  rows: ReadonlyArray<AuditListRow>;
  /** The quick filters shown as buttons. "week" and "mine" are handled here; any other key is a check on the row. */
  quick: ReadonlyArray<QuickChip>;
  /** A quick filter chosen by the address, for example from a line of the overview. */
  initialQuick?: string;
  /** Today in Berlin (yyyy-mm-dd), from the server, so the first render matches the server markup. */
  today: string;
  /** The viewer's own name as the lists show it. Without it "Nur ich" is not offered. */
  viewer?: string;
  kindLabel: string;
  extraLabel?: string;
  emptyTitle: string;
  emptyDescription: string;
  csvName: string;
  capped?: boolean;
  incomplete?: boolean;
}) {
  const chips = useMemo(() => quick.filter((chip) => chip.key !== QUICK_MINE || Boolean(viewer)), [quick, viewer]);
  const [query, setQuery] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [kind, setKind] = useState("");
  const [person, setPerson] = useState("");
  const [extra, setExtra] = useState("");
  const [active, setActive] = useState<string[]>(() => (initialQuick && chips.some((chip) => chip.key === initialQuick) ? [initialQuick] : []));
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [asTable, setAsTable] = useState(false);
  const [shown, setShown] = useState(FIRST);
  const [openId, setOpenId] = useState("");
  const filterId = useId();

  const kinds = useMemo(() => sorted(rows.map((row) => row.kind)), [rows]);
  const people = useMemo(() => sorted(rows.map((row) => row.person)), [rows]);
  const extras = useMemo(() => sorted(rows.map((row) => row.extra ?? "")), [rows]);
  const filtered = useMemo(
    () => applyQuickFilters(filterAuditRows(rows, { query, from, to, kind, person, extra }), active, { today, viewer }),
    [active, extra, from, kind, person, query, rows, to, today, viewer],
  );
  const dayTotals = useMemo(() => new Map(groupByDay(filtered).map((group) => [group.day, group.rows.length])), [filtered]);
  const groups = groupByDay(filtered.slice(0, shown));
  const chosen = [from, to, kind, person, extra].filter(Boolean).length;
  const narrowed = Boolean(chosen || query.trim() || active.length);

  /* Any change starts again at the newest entries. */
  const choose = (apply: (value: string) => void) => (value: string) => {
    apply(value === ALL ? "" : value);
    setShown(FIRST);
  };

  function leaveAddressFilter() {
    /* A filter that came from the address stops being "the address" as soon as the person changes it. */
    if (initialQuick && window.location.search) window.history.replaceState(null, "", window.location.pathname);
  }

  function toggle(key: string) {
    setActive((current) => (current.includes(key) ? current.filter((item) => item !== key) : [...current, key]));
    setShown(FIRST);
    leaveAddressFilter();
  }

  function reset() {
    setQuery("");
    setFrom("");
    setTo("");
    setKind("");
    setPerson("");
    setExtra("");
    setActive([]);
    setShown(FIRST);
    leaveAddressFilter();
  }

  const choice = (name: string, value: string, apply: (value: string) => void, values: ReadonlyArray<string>) => (
    <Field label={name}>
      <Select
        aria-label={name}
        value={value || ALL}
        onChange={choose(apply)}
        options={[{ value: ALL, label: "Alle" }, ...values.map((item) => ({ value: item, label: item }))]}
      />
    </Field>
  );

  if (!rows.length) {
    return <Card><EmptyState title={emptyTitle} description={emptyDescription} size="sm" /></Card>;
  }

  return (
    <>
      <div className="ui-toolbar audit-toolbar">
        <label className="ui-input-wrap">
          <Search aria-hidden="true" />
          <input className="ui-input" type="search" aria-label={`${noun} durchsuchen`} placeholder="Suchen …" value={query} onChange={(event) => { setQuery(event.target.value); setShown(FIRST); }} />
        </label>
        <Button
          onClick={() => downloadCsv(csvName, buildAuditCsv(headers, filtered.map((row) => row.cells)))}
          disabled={!filtered.length}
          aria-label={`${noun} herunterladen (CSV-Datei)`}
          title="Lädt die angezeigten Einträge als CSV-Datei herunter. Du kannst sie mit Excel öffnen."
        >
          <Download aria-hidden="true" /> Herunterladen
        </Button>
      </div>

      <div className="audit-quick">
        <div className="ui-chips" role="group" aria-label="Schnellfilter">
          {chips.map((chip) => (
            <button key={chip.key} type="button" aria-pressed={active.includes(chip.key)} title={chip.hint} onClick={() => toggle(chip.key)}>
              {chip.label}
            </button>
          ))}
          <button
            type="button"
            className="audit-more-toggle"
            aria-expanded={filtersOpen}
            aria-controls={filterId}
            onClick={() => setFiltersOpen((open) => !open)}
          >
            <SlidersHorizontal aria-hidden="true" /> {chosen ? `Mehr Filter (${chosen})` : "Mehr Filter"}
          </button>
        </div>
      </div>

      <div id={filterId} className="audit-filters" data-open={filtersOpen || undefined} data-columns={extraLabel ? 5 : 4}>
        <Field label="Von"><DateField value={from} onChange={choose(setFrom)} aria-label="Von" /></Field>
        <Field label="Bis"><DateField value={to} onChange={choose(setTo)} aria-label="Bis" /></Field>
        {choice(kindLabel, kind, setKind, kinds)}
        {extraLabel ? choice(extraLabel, extra, setExtra, extras) : null}
        {choice("Person", person, setPerson, people)}
      </div>

      <div className="audit-result">
        <p className="audit-result-count" role="status">
          {narrowed ? `${number(filtered.length)} von ${number(rows.length)} ${noun}` : `${number(rows.length)} ${noun}`}
        </p>
        {narrowed ? (
          <Button size="sm" variant="ghost" onClick={reset}>
            <X aria-hidden="true" /> Filter zurücksetzen
          </Button>
        ) : null}
        <div className="audit-view-toggle" role="group" aria-label="Darstellung">
          <button type="button" aria-pressed={!asTable} onClick={() => setAsTable(false)}><Rows3 aria-hidden="true" /> Liste</button>
          <button type="button" aria-pressed={asTable} onClick={() => setAsTable(true)}><Table2 aria-hidden="true" /> Tabelle</button>
        </div>
      </div>

      {capped ? (
        <Alert tone="warning">
          Die Liste zeigt die neuesten {number(rows.length)} Einträge. Ältere Einträge fehlen hier und im Download, damit die Seite schnell bleibt.
        </Alert>
      ) : null}
      {incomplete ? (
        <Alert tone="warning">
          Ein Teil der Einträge fehlt hier und im Download. Der Grund: Sehr viele Einträge wurden in genau derselben Sekunde gespeichert, zum Beispiel wenn viele Dinge auf einmal geändert wurden. Von diesen Einträgen kann die Liste nicht alle abrufen.
        </Alert>
      ) : null}

      <Card flush clip aria-label={label}>
        {filtered.length ? (
          <>
            <div className="audit-views" data-view={asTable ? "table" : "list"}>
              <div className="audit-list-view">
                <p className="audit-hint">Tippe auf einen Eintrag, um Details anzuzeigen.</p>
                {groups.map((group) => (
                  <section className="audit-day" key={group.day}>
                    <h2 className="audit-day-head">
                      <span>{relativeDayLabel(group.day, today)}</span>
                      <span>{number(dayTotals.get(group.day) ?? group.rows.length)} {(dayTotals.get(group.day) ?? group.rows.length) === 1 ? "Eintrag" : "Einträge"}</span>
                    </h2>
                    <List role="list">
                      {group.rows.map((row) => {
                        const open = openId === row.id;
                        return (
                          <div className="audit-item" role="listitem" key={row.id}>
                            <Row
                              className="ui-row-wrap"
                              title={row.title}
                              subtitle={row.subtitle}
                              aria-expanded={open}
                              onClick={() => setOpenId(open ? "" : row.id)}
                              trailing={
                                <>
                                  <span className="audit-item-figures">
                                    {row.amount ? <span className="ui-amount" data-tone={row.amount.incoming ? "in" : undefined}>{row.amount.text}</span> : null}
                                    {row.status ? <Status tone={row.status.tone}>{row.status.label}</Status> : null}
                                  </span>
                                  <span className="audit-item-more">
                                    <span className="audit-item-more-text">{open ? "Details ausblenden" : "Details anzeigen"}</span>
                                    <ChevronDown className="audit-item-chevron" aria-hidden="true" size={16} />
                                  </span>
                                </>
                              }
                            />
                            {open ? (
                              <div className="audit-item-details">
                                <Facts items={headers.map((header, index) => ({ label: header, value: row.cells[index] || "–" }))} />
                              </div>
                            ) : null}
                          </div>
                        );
                      })}
                    </List>
                  </section>
                ))}
              </div>
              <div className="audit-table-desktop ui-table-wrap">
                <table className="ui-table audit-table">
                  <caption className="sr-only">{label}</caption>
                  <thead>
                    <tr>{headers.map((header) => <th key={header} scope="col" data-align={numericColumns.includes(header) ? "end" : undefined}>{header}</th>)}</tr>
                  </thead>
                  <tbody>
                    {filtered.slice(0, shown).map((row) => (
                      <tr key={row.id}>
                        {headers.map((header, index) => {
                          const value = row.cells[index] || "–";
                          return header === rowHeader
                            ? <th key={header} scope="row">{value}</th>
                            : <td key={header} data-align={numericColumns.includes(header) ? "end" : undefined}>{value}</td>;
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            {filtered.length > shown ? (
              <div className="ui-card-more">
                <Button variant="ghost" onClick={() => setShown((value) => value + MORE)}>
                  Mehr anzeigen ({number(shown)} von {number(filtered.length)})
                </Button>
              </div>
            ) : null}
          </>
        ) : (
          <EmptyState title="Keine passenden Einträge" description="Nimm einen Filter heraus oder ändere die Suche." size="sm" action={<Button size="sm" onClick={reset}>Filter zurücksetzen</Button>} />
        )}
      </Card>
    </>
  );
}

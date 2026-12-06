"use client";

import { ChevronDown, Download, Search, SlidersHorizontal, X } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { Alert, Button, Card, DateField, EmptyState, Facts, Field, List, Row, Select, Status, type Tone } from "@/components/kit";
import { buildAuditCsv } from "@/features/audit/csv";
import { dayLabel, filterAuditRows, groupByDay } from "@/features/audit/filter";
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
  rows,
  kindLabel,
  extraLabel,
  findings,
  initialFinding,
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
  rows: ReadonlyArray<AuditListRow>;
  kindLabel: string;
  extraLabel?: string;
  /** Checks the overview links to, by their address key. */
  findings?: Readonly<Record<string, string>>;
  initialFinding?: string;
  emptyTitle: string;
  emptyDescription: string;
  csvName: string;
  capped?: boolean;
  incomplete?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [kind, setKind] = useState("");
  const [person, setPerson] = useState("");
  const [extra, setExtra] = useState("");
  const [finding, setFinding] = useState(initialFinding && findings?.[initialFinding] ? initialFinding : "");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [shown, setShown] = useState(FIRST);
  const [openId, setOpenId] = useState("");
  const filterId = useId();

  const kinds = useMemo(() => sorted(rows.map((row) => row.kind)), [rows]);
  const people = useMemo(() => sorted(rows.map((row) => row.person)), [rows]);
  const extras = useMemo(() => sorted(rows.map((row) => row.extra ?? "")), [rows]);
  const filtered = useMemo(
    () => filterAuditRows(rows, { query, from, to, kind, person, extra, finding }),
    [extra, finding, from, kind, person, query, rows, to],
  );
  const dayTotals = useMemo(() => new Map(groupByDay(filtered).map((group) => [group.day, group.rows.length])), [filtered]);
  const groups = groupByDay(filtered.slice(0, shown));
  const chosen = [from, to, kind, person, extra].filter(Boolean).length;
  const narrowed = Boolean(chosen || query.trim() || finding);

  /* Any change starts again at the newest entries. */
  const choose = (apply: (value: string) => void) => (value: string) => {
    apply(value === ALL ? "" : value);
    setShown(FIRST);
  };

  function clearFinding() {
    setFinding("");
    setShown(FIRST);
    window.history.replaceState(null, "", window.location.pathname);
  }

  function reset() {
    setQuery("");
    setFrom("");
    setTo("");
    setKind("");
    setPerson("");
    setExtra("");
    clearFinding();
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
        <Button className="audit-filter-toggle" aria-expanded={filtersOpen} aria-controls={filterId} onClick={() => setFiltersOpen((open) => !open)}>
          <SlidersHorizontal aria-hidden="true" /> {chosen ? `Filter (${chosen})` : "Filter"}
        </Button>
        <Button
          onClick={() => downloadCsv(csvName, buildAuditCsv(headers, filtered.map((row) => row.cells)))}
          disabled={!filtered.length}
        >
          <Download aria-hidden="true" /> CSV
        </Button>
      </div>

      <div id={filterId} className="audit-filters" data-open={filtersOpen || undefined} data-columns={extraLabel ? 5 : 4}>
        <Field label="Von"><DateField value={from} onChange={choose(setFrom)} aria-label="Von" /></Field>
        <Field label="Bis"><DateField value={to} onChange={choose(setTo)} aria-label="Bis" /></Field>
        {choice(kindLabel, kind, setKind, kinds)}
        {extraLabel ? choice(extraLabel, extra, setExtra, extras) : null}
        {choice("Person", person, setPerson, people)}
      </div>

      <div className="audit-result">
        {finding ? (
          <button type="button" className="audit-finding-chip" onClick={clearFinding}>
            <span>{findings?.[finding]}</span>
            <X aria-hidden="true" />
            <span className="sr-only">Prüfpunkt nicht mehr filtern</span>
          </button>
        ) : null}
        <p className="audit-result-count" role="status">
          {narrowed ? `${number(filtered.length)} von ${number(rows.length)} ${noun}` : `${number(rows.length)} ${noun}`}
        </p>
        {narrowed ? <Button size="sm" variant="ghost" onClick={reset}>Zurücksetzen</Button> : null}
      </div>

      {capped ? <Alert tone="warning">Geladen sind die neuesten {number(rows.length)} Einträge. Ältere fehlen hier und im Export.</Alert> : null}
      {incomplete ? <Alert tone="warning">Sehr viele Einträge tragen denselben Zeitpunkt. Ein Teil davon fehlt hier und im Export.</Alert> : null}

      <Card flush clip aria-label={label}>
        {filtered.length ? (
          <>
            <div className="audit-list-view">
            {groups.map((group) => (
              <section className="audit-day" key={group.day}>
                <h2 className="audit-day-head">
                  <span>{dayLabel(group.day)}</span>
                  <span>{number(dayTotals.get(group.day) ?? group.rows.length)}</span>
                </h2>
                <List>
                  {group.rows.map((row) => {
                    const open = openId === row.id;
                    return (
                      <div className="audit-item" key={row.id}>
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
                              <ChevronDown className="audit-item-chevron" aria-hidden="true" size={16} />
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
                  <tr>{headers.map((header) => <th key={header} scope="col">{header}</th>)}</tr>
                </thead>
                <tbody>
                  {filtered.slice(0, shown).map((row) => (
                    <tr key={row.id}>
                      {headers.map((header, index) => <td key={`${row.id}-${header}`} data-label={header}>{row.cells[index] || "–"}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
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
          <EmptyState title="Keine passenden Einträge" description="Passe Suche oder Filter an." size="sm" action={<Button size="sm" onClick={reset}>Zurücksetzen</Button>} />
        )}
      </Card>
    </>
  );
}

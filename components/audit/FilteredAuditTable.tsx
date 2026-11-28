"use client";

import { Download } from "lucide-react";
import { useMemo, useState } from "react";
import { Button, Card, DateField, EmptyState, Field, Select } from "@/components/kit";
import { buildAuditCsv } from "@/features/audit/csv";
import { filterAuditRows } from "@/features/audit/filter";

export type AuditTableRow = {
  id: string;
  date: string;
  kind: string;
  person: string;
  cells: ReadonlyArray<string>;
};

const ALL_FILTER_VALUE = "__all__";

export function FilteredAuditTable({
  title,
  description,
  headers,
  rows,
  kindLabel,
  emptyTitle,
  emptyDescription,
  csvName,
}: {
  title: string;
  description: string;
  headers: ReadonlyArray<string>;
  rows: ReadonlyArray<AuditTableRow>;
  kindLabel: string;
  emptyTitle: string;
  emptyDescription: string;
  csvName: string;
}) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [kind, setKind] = useState("");
  const [person, setPerson] = useState("");
  const kinds = useMemo(() => [...new Set(rows.map((row) => row.kind).filter(Boolean))].sort((a, b) => a.localeCompare(b, "de")), [rows]);
  const people = useMemo(() => [...new Set(rows.map((row) => row.person).filter(Boolean))].sort((a, b) => a.localeCompare(b, "de")), [rows]);
  const filteredRows = useMemo(() => filterAuditRows(rows, { from, to, kind, person }), [from, kind, person, rows, to]);

  function exportCsv() {
    const csv = buildAuditCsv(headers, filteredRows.map((row) => row.cells));
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = csvName;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <Card
      title={title}
      description={description}
      actions={
        <Button onClick={exportCsv} disabled={!filteredRows.length}>
          <Download aria-hidden="true" /> CSV exportieren
        </Button>
      }
      flush
      clip
      className="audit-table-card"
    >
      <div className="audit-filters" aria-label="Prüfdaten filtern">
        <Field label="Von">
          <DateField value={from} onChange={setFrom} aria-label="Von" />
        </Field>
        <Field label="Bis">
          <DateField value={to} onChange={setTo} aria-label="Bis" />
        </Field>
        <Field label={kindLabel}>
          <Select
            value={kind || ALL_FILTER_VALUE}
            onChange={(value) => setKind(value === ALL_FILTER_VALUE ? "" : value)}
            options={[{ value: ALL_FILTER_VALUE, label: "Alle" }, ...kinds.map((value) => ({ value, label: value }))]}
            aria-label={kindLabel}
          />
        </Field>
        <Field label="Person">
          <Select
            value={person || ALL_FILTER_VALUE}
            onChange={(value) => setPerson(value === ALL_FILTER_VALUE ? "" : value)}
            options={[{ value: ALL_FILTER_VALUE, label: "Alle" }, ...people.map((value) => ({ value, label: value }))]}
            aria-label="Person"
          />
        </Field>
        <p className="audit-result-count" role="status">{filteredRows.length} von {rows.length} Einträgen</p>
      </div>

      {filteredRows.length ? (
        <>
          <div className="audit-table-desktop">
            <table className="ui-table audit-table">
              <caption className="sr-only">{title}</caption>
              <thead><tr>{headers.map((header) => <th key={header} scope="col">{header}</th>)}</tr></thead>
              <tbody>
                {filteredRows.map((row) => (
                  <tr key={row.id}>
                    {headers.map((header, index) => (
                      <td key={`${row.id}-${header}`} data-label={header}>{row.cells[index] ?? "–"}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="audit-table-mobile" role="list" aria-label={`${title}, gestapelte Ansicht`}>
            {filteredRows.map((row) => (
              <article className="audit-mobile-row" role="listitem" key={row.id}>
                <dl>
                  {headers.map((header, index) => (
                    <div className="audit-mobile-field" key={`${row.id}-${header}`}>
                      <dt>{header}</dt>
                      <dd>{row.cells[index] ?? "–"}</dd>
                    </div>
                  ))}
                </dl>
              </article>
            ))}
          </div>
        </>
      ) : (
        <EmptyState
          title={rows.length ? "Keine passenden Einträge" : emptyTitle}
          description={rows.length ? "Passe die Filter an, um weitere Einträge zu sehen." : emptyDescription}
          size="sm"
        />
      )}
    </Card>
  );
}

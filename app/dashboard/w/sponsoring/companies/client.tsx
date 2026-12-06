"use client";

import { ArrowDown, ArrowUp, ArrowUpDown, Download, Plus } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Alert, Button, Card, EmptyState, List, Page, Row, Select, SkeletonRows, Tabs } from "@/components/kit";
import { useAccess } from "@/components/auth/AccessProvider";
import { CompanyFilterBar, useCompanyFilters } from "@/components/sponsoring/companies/CompanyFilterBar";
import { StatusBadge, daysUntil, dateOrDash, euroOrDash, isOpen, useSponsoring } from "@/components/sponsoring/shared";
import { StatusLegend } from "@/components/sponsoring/StatusLegend";
import { useSponsorDialogs } from "@/components/sponsoring/useDialogs";
import { setQueryParam } from "@/features/finance/transactions/query-params";
import { exportCompaniesCsv } from "@/features/sponsoring/actions/export";
import type { SponsorCompany } from "@/features/sponsoring/actions/sponsoring";
import { matchesCompany } from "@/features/sponsoring/filters";
import type { SponsoringData } from "@/features/sponsoring/types";

type Filter = "all" | "open" | "pledged" | "declined";
type SortKey = "name" | "status" | "pledged" | "nextStep";
type SortDirection = "asc" | "desc";
type SortChoice = `${SortKey}:${SortDirection}`;

/* The list on narrow screens has no column heads to sort with. */
const sortChoices: ReadonlyArray<{ value: SortChoice; label: string }> = [
  { value: "name:asc", label: "Name A bis Z" },
  { value: "nextStep:asc", label: "Nach nächstem Schritt" },
  { value: "status:asc", label: "Nach Stand" },
  { value: "pledged:desc", label: "Größte Zusage zuerst" },
];

const statusOrder: Record<SponsorCompany["status"], number> = {
  idea: 0,
  contacted: 1,
  replied: 2,
  negotiating: 3,
  pledged: 4,
  paid: 5,
  declined: 6,
};

const collator = new Intl.Collator("de", { numeric: true, sensitivity: "base" });

function compareCompanies(left: SponsorCompany, right: SponsorCompany, key: SortKey, direction: SortDirection) {
  const multiplier = direction === "asc" ? 1 : -1;
  if (key === "pledged") {
    if (left.pledgedMinor === null) return right.pledgedMinor === null ? 0 : 1;
    if (right.pledgedMinor === null) return -1;
    return (left.pledgedMinor - right.pledgedMinor) * multiplier;
  }

  let comparison = 0;
  if (key === "name") comparison = collator.compare(left.name, right.name);
  if (key === "status") comparison = statusOrder[left.status] - statusOrder[right.status];
  if (key === "nextStep") {
    comparison = collator.compare(left.nextStep || (left.nextStepOn ? "Termin" : ""), right.nextStep || (right.nextStepOn ? "Termin" : ""));
    if (comparison === 0) comparison = collator.compare(left.nextStepOn, right.nextStepOn);
  }
  return comparison === 0 ? collator.compare(left.name, right.name) : comparison * multiplier;
}

export default function SponsoringCompaniesPage({ initialData }: { initialData: SponsoringData | null }) {
  const { can } = useAccess();
  const { data, error, loading, reload } = useSponsoring(initialData);
  const { openDetail, openNew, dialogs } = useSponsorDialogs(data, () => { void reload(); });
  const requestedCompany = useSearchParams().get("firma");
  const [filter, setFilter] = useState<Filter>("all");
  const { filters, active: filtering, reset } = useCompanyFilters();
  const [sort, setSort] = useState<{ key: SortKey; direction: SortDirection }>({ key: "name", direction: "asc" });
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");

  const companies = useMemo(() => data?.companies ?? [], [data]);

  useEffect(() => {
    if (!requestedCompany || !data) return;
    const timer = window.setTimeout(() => {
      if (companies.some((company) => company.id === requestedCompany)) openDetail(requestedCompany);
      setQueryParam("firma", null);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [companies, data, openDetail, requestedCompany]);

  const counts = useMemo(() => ({
    all: companies.length,
    open: companies.filter((item) => isOpen(item) && item.status !== "pledged").length,
    pledged: companies.filter((item) => item.status === "pledged" || item.status === "paid").length,
    declined: companies.filter((item) => item.status === "declined").length,
  }), [companies]);

  const viewerId = data?.viewerId ?? "";
  const filtered = useMemo(() => companies.filter((item) => {
    if (filter === "open" && !(isOpen(item) && item.status !== "pledged")) return false;
    if (filter === "pledged" && item.status !== "pledged" && item.status !== "paid") return false;
    if (filter === "declined" && item.status !== "declined") return false;
    return matchesCompany(item, filters, viewerId);
  }), [companies, filter, filters, viewerId]);

  const visible = useMemo(
    () => [...filtered].sort((left, right) => compareCompanies(left, right, sort.key, sort.direction)),
    [filtered, sort],
  );

  async function downloadVisible() {
    if (!visible.length || exporting) return;
    setExportError("");
    setExporting(true);
    try {
      const result = await exportCompaniesCsv({ companyIds: visible.map((company) => company.id) });
      if (!result.ok) {
        setExportError(result.error === "FORBIDDEN"
          ? "Du darfst diese Firmen nicht exportieren."
          : "Die Firmen konnten nicht exportiert werden. Bitte versuche es erneut.");
        return;
      }

      const url = URL.createObjectURL(new Blob([result.csv], { type: "text/csv;charset=utf-8" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = result.filename;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setExportError("Der Export ist fehlgeschlagen. Bitte versuche es erneut.");
    } finally {
      setExporting(false);
    }
  }

  function sortHeader(key: SortKey, label: string, alignEnd = false) {
    const active = sort.key === key;
    const nextDirection = active && sort.direction === "asc" ? "descending" : "ascending";
    const Icon = active ? (sort.direction === "asc" ? ArrowUp : ArrowDown) : ArrowUpDown;
    return (
      <th scope="col" data-align={alignEnd ? "end" : undefined} aria-sort={active ? (sort.direction === "asc" ? "ascending" : "descending") : "none"}>
        <Button
          variant="ghost"
          size="sm"
          aria-label={`Nach ${label} ${nextDirection} sortieren`}
          onClick={() => setSort((current) => ({
            key,
            direction: current.key === key && current.direction === "asc" ? "desc" : "asc",
          }))}
        >
          {label}<Icon aria-hidden="true" />
        </Button>
      </th>
    );
  }

  const narrowed = filtering || filter !== "all";
  const resetAll = () => { reset(); setFilter("all"); };

  return (
    <Page
      className="sponsor-companies-page"
      title="Firmen"
      eyebrow="Sponsoring"
      description="Alle Firmen, die ihr als Sponsor anfragen wollt. Tippe eine Firma an, um Kontakte, nächsten Schritt und Verlauf zu sehen."
      aria-busy={loading}
      actions={companies.length ? (
        <>
          {can("sponsoring:view") ? (
            <Button variant="secondary" onClick={() => { void downloadVisible(); }} disabled={loading || exporting || !visible.length} aria-busy={exporting}>
              <Download aria-hidden="true" />{exporting ? "Wird exportiert …" : "Exportieren"}
            </Button>
          ) : null}
          {can("sponsoring:edit") ? <Button variant="primary" onClick={openNew}><Plus aria-hidden="true" /> Firma hinzufügen</Button> : null}
        </>
      ) : undefined}
    >
      {error ? <Alert tone="danger" action={<Button size="sm" onClick={() => { void reload(); }}>Erneut laden</Button>}>{error}</Alert> : null}
      {exportError ? <Alert tone="danger">{exportError}</Alert> : null}

      {companies.length ? (
        <>
          <CompanyFilterBar companies={companies} viewerId={viewerId}>
            <Select<SortChoice>
              className="sponsor-companies-sort"
              value={`${sort.key}:${sort.direction}`}
              onChange={(value) => { const [key, direction] = value.split(":") as [SortKey, SortDirection]; setSort({ key, direction }); }}
              options={sortChoices}
              placeholder="Eigene Sortierung"
              aria-label="Sortierung"
              variant="toolbar"
            />
          </CompanyFilterBar>
          <Tabs
            label="Status filtern"
            value={filter}
            onChange={setFilter}
            items={[
              { value: "all", label: "Alle", count: counts.all },
              { value: "open", label: "Offen", count: counts.open },
              { value: "pledged", label: "Zugesagt", count: counts.pledged },
              { value: "declined", label: "Abgesagt", count: counts.declined },
            ]}
          />
          <StatusLegend />
          {narrowed ? (
            <p className="sponsor-filter-note" role="status">
              {visible.length} von {companies.length} {companies.length === 1 ? "Firma" : "Firmen"}
              <Button size="sm" variant="ghost" onClick={resetAll}>Filter zurücksetzen</Button>
            </p>
          ) : null}
        </>
      ) : null}

      {loading && !data ? (
        <Card flush><SkeletonRows rows={5} label="Firmen werden geladen …" /></Card>
      ) : !companies.length ? (
        <Card>
          <EmptyState title="Noch keine Firma" description="Trage Firmen ein, die ihr anfragen wollt. Der Name reicht, den Rest ergänzt ihr später." action={can("sponsoring:edit") ? <Button variant="primary" onClick={openNew}>Firma hinzufügen</Button> : undefined} />
        </Card>
      ) : !visible.length ? (
        <Card><EmptyState size="sm" title="Nichts gefunden" description="Ändere die Suche oder den Filter." action={<Button onClick={resetAll}>Filter zurücksetzen</Button>} /></Card>
      ) : (
        <div className="sponsor-companies-results">
          <Card flush clip className="sponsor-companies-list">
            <List>
              {visible.map((item) => {
                const late = Boolean(item.nextStepOn && isOpen(item) && daysUntil(item.nextStepOn) < 0);
                const step = item.nextStep || item.nextStepOn ? `${item.nextStep || "Termin"}${item.nextStepOn ? ` · ${dateOrDash(item.nextStepOn)}` : ""}` : "";
                return (
                  <Row
                    key={item.id}
                    className="sponsor-company-row"
                    title={item.name}
                    subtitle={(
                      <>
                        <span>{[item.branch, item.ownerName ?? "Niemand zuständig"].filter(Boolean).join(" · ")}</span>
                        {step ? <span className="sponsor-company-step" data-late={late || undefined}>{late ? "Überfällig: " : ""}{step}</span> : null}
                      </>
                    )}
                    trailing={<>{item.pledgedMinor !== null ? <span className="ui-amount">{euroOrDash(item.pledgedMinor)}</span> : null}<StatusBadge status={item.status} /></>}
                    onClick={() => openDetail(item.id)}
                  />
                );
              })}
            </List>
          </Card>
          <Card flush clip className="sponsor-companies-grid">
            <div className="ui-table-wrap">
              <table className="ui-table ui-table-rows sponsor-companies-table" aria-label="Firmen">
                <thead>
                  <tr>
                    {sortHeader("name", "Firma")}
                    {sortHeader("status", "Stand")}
                    <th scope="col">Zuständig</th>
                    <th scope="col">Letzter Kontakt</th>
                    {sortHeader("nextStep", "Nächster Schritt")}
                    {sortHeader("pledged", "Zugesagt", true)}
                  </tr>
                </thead>
                <tbody>
                  {visible.map((item) => {
                    const late = item.nextStepOn && isOpen(item) && daysUntil(item.nextStepOn) < 0;
                    return (
                      <tr key={item.id}>
                        <td>
                          <button type="button" className="ui-cell-button sponsor-company-cell" title={item.name} onClick={() => openDetail(item.id)}>
                            <b>{item.name}</b>
                            <span className="ui-muted">{[item.branch, item.contactName, item.packageName].filter(Boolean).join(" · ") || "Keine Angaben"}</span>
                          </button>
                        </td>
                        <td><StatusBadge status={item.status} /></td>
                        <td>{item.ownerName ?? <span className="ui-muted">Niemand</span>}</td>
                        <td>{dateOrDash(item.lastContactOn)}</td>
                        <td>
                          {item.nextStep || item.nextStepOn ? (
                            <span data-late={late || undefined}>{item.nextStep || "Termin"}{item.nextStepOn ? ` · ${dateOrDash(item.nextStepOn)}` : ""}</span>
                          ) : "–"}
                        </td>
                        <td data-align="end">{euroOrDash(item.pledgedMinor)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}
      {dialogs}
    </Page>
  );
}

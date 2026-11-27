"use client";

import { Plus, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { Alert, Button, Card, EmptyState, Page, SkeletonRows, Tabs } from "@/components/kit";
import { useAccess } from "@/components/auth/AccessProvider";
import { StatusBadge, daysUntil, dateOrDash, euroOrDash, isOpen, useSponsoring } from "@/components/sponsoring/shared";
import { useSponsorDialogs } from "@/components/sponsoring/useDialogs";

type Filter = "all" | "open" | "pledged" | "declined";

export default function SponsoringCompaniesPage() {
  const { can } = useAccess();
  const { data, error, loading, reload } = useSponsoring();
  const { openDetail, openNew, dialogs } = useSponsorDialogs(data, () => { void reload(); });
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");

  const companies = useMemo(() => data?.companies ?? [], [data]);
  const counts = useMemo(() => ({
    all: companies.length,
    open: companies.filter((item) => isOpen(item) && item.status !== "pledged").length,
    pledged: companies.filter((item) => item.status === "pledged" || item.status === "paid").length,
    declined: companies.filter((item) => item.status === "declined").length,
  }), [companies]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return companies.filter((item) => {
      if (filter === "open" && !(isOpen(item) && item.status !== "pledged")) return false;
      if (filter === "pledged" && item.status !== "pledged" && item.status !== "paid") return false;
      if (filter === "declined" && item.status !== "declined") return false;
      return !needle || [item.name, item.branch, item.contactName, item.ownerName ?? ""].some((value) => value.toLowerCase().includes(needle));
    });
  }, [companies, filter, query]);

  return (
    <Page
      title="Firmen"
      eyebrow="Sponsoring"
      aria-busy={loading}
      actions={can("sponsoring:edit") ? <Button variant="primary" onClick={openNew}><Plus aria-hidden="true" /> Firma hinzufügen</Button> : undefined}
    >
      {error ? <Alert tone="danger" action={<Button size="sm" onClick={() => { void reload(); }}>Erneut laden</Button>}>{error}</Alert> : null}

      <div className="ui-toolbar">
        <label className="ui-input-wrap">
          <Search aria-hidden="true" />
          <input className="ui-input" placeholder="Firma, Branche oder Person suchen …" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
        <Tabs
          label="Filter"
          value={filter}
          onChange={setFilter}
          items={[
            { value: "all", label: "Alle", count: counts.all },
            { value: "open", label: "Offen", count: counts.open },
            { value: "pledged", label: "Zugesagt", count: counts.pledged },
            { value: "declined", label: "Abgesagt", count: counts.declined },
          ]}
        />
      </div>

      {loading && !data ? (
        <Card flush><SkeletonRows rows={5} label="Firmen werden geladen…" /></Card>
      ) : !companies.length ? (
        <Card>
          <EmptyState title="Noch keine Firma" description="Trage Firmen ein, die ihr anfragen wollt." action={can("sponsoring:edit") ? <Button variant="primary" onClick={openNew}>Firma hinzufügen</Button> : undefined} />
        </Card>
      ) : !visible.length ? (
        <Card><EmptyState size="sm" title="Nichts gefunden" description="Ändere die Suche oder den Filter." /></Card>
      ) : (
        <Card flush clip>
          <div className="ui-table-wrap">
            <table className="ui-table ui-table-rows" aria-label="Firmen">
              <thead>
                <tr>
                  <th scope="col">Firma</th>
                  <th scope="col">Stand</th>
                  <th scope="col" data-hide="narrow">Zuständig</th>
                  <th scope="col" data-hide="narrow">Letzter Kontakt</th>
                  <th scope="col" data-hide="narrow">Nächster Schritt</th>
                  <th scope="col" data-align="end">Zugesagt</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((item) => {
                  const late = item.nextStepOn && isOpen(item) && daysUntil(item.nextStepOn) < 0;
                  return (
                    <tr key={item.id}>
                      <td>
                        <button type="button" className="ui-cell-button" onClick={() => openDetail(item.id)}>
                          <b>{item.name}</b>
                          <span className="ui-muted">{[item.branch, item.contactName].filter(Boolean).join(" · ") || "Keine Angaben"}</span>
                        </button>
                      </td>
                      <td><StatusBadge status={item.status} /></td>
                      <td data-hide="narrow">{item.ownerName ?? <span className="ui-muted">Niemand</span>}</td>
                      <td data-hide="narrow">{dateOrDash(item.lastContactOn)}</td>
                      <td data-hide="narrow">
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
      )}
      {dialogs}
    </Page>
  );
}

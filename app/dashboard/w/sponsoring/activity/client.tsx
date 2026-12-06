"use client";

import { MessagesSquare } from "lucide-react";
import { useMemo, useState } from "react";
import { Alert, Button, Card, EmptyState, List, Page, Row, Section, Select, SkeletonRows, Tile } from "@/components/kit";
import { useAccess } from "@/components/auth/AccessProvider";
import { CompanyFilterBar, useCompanyFilters } from "@/components/sponsoring/companies/CompanyFilterBar";
import { useSponsoring } from "@/components/sponsoring/shared";
import { useSponsorDialogs } from "@/components/sponsoring/useDialogs";
import { matchesCompany } from "@/features/sponsoring/filters";
import { ACTIVITY_KINDS, ACTIVITY_LABELS, type ActivityKind } from "@/features/sponsoring/schemas/sponsoring";
import type { SponsoringData } from "@/features/sponsoring/types";
import { formatGermanDate } from "@/lib/ui/calendar";

type KindFilter = "all" | ActivityKind;

export default function SponsoringActivityPage({ initialData }: { initialData: SponsoringData | null }) {
  const { can } = useAccess();
  const { data, error, loading, reload } = useSponsoring(initialData);
  const { openDetail, openLog, openNew, dialogs } = useSponsorDialogs(data, () => { void reload(); });
  const { filters, active, reset } = useCompanyFilters();
  const [kindFilter, setKindFilter] = useState<KindFilter>("all");
  const [personFilter, setPersonFilter] = useState("");

  const activities = useMemo(() => data?.activities ?? [], [data]);
  const peopleOptions = useMemo(() => [
    { value: "", label: "Von allen" },
    ...[...new Map(activities.map((item) => [item.authorId, item.authorName])).entries()]
      .map(([id, name]) => ({ value: id, label: `Von ${name}` }))
      .sort((a, b) => a.label.localeCompare(b.label, "de")),
  ], [activities]);

  /* The shared search finds a company by its details or by what was written about it. */
  const visible = useMemo(() => {
    const companies = new Map((data?.companies ?? []).map((company) => [company.id, company]));
    return activities.filter((item) => {
      if (kindFilter !== "all" && item.kind !== kindFilter) return false;
      if (personFilter && item.authorId !== personFilter) return false;
      const company = companies.get(item.companyId);
      return company !== undefined && matchesCompany(company, filters, data?.viewerId ?? "", [item.summary, item.authorName]);
    });
  }, [activities, data, filters, kindFilter, personFilter]);

  /* Newest day first, as the server sends them. */
  const days = useMemo(() => {
    const groups = new Map<string, typeof visible>();
    for (const item of visible) groups.set(item.occurredOn, [...(groups.get(item.occurredOn) ?? []), item]);
    return [...groups.entries()];
  }, [visible]);

  const mayEdit = can("sponsoring:edit");
  const hasCompanies = Boolean(data?.companies.length);
  const narrowed = active || kindFilter !== "all" || personFilter !== "";
  const resetAll = () => { reset(); setKindFilter("all"); setPersonFilter(""); };

  return (
    <Page
      className="sponsor-activity-page"
      title="Firmen"
      eyebrow="Sponsoring"
      description="Hier steht, wann ihr mit welcher Firma gesprochen oder geschrieben habt, das Neueste zuerst."
      aria-busy={loading}
      actions={mayEdit && hasCompanies ? <Button variant="primary" onClick={() => openLog()}><MessagesSquare aria-hidden="true" /> Kontakt erfassen</Button> : undefined}
    >
      {error ? <Alert tone="danger" action={<Button size="sm" onClick={() => { void reload(); }}>Erneut laden</Button>}>{error}</Alert> : null}
      {loading && !data ? (
        <Card flush><SkeletonRows rows={5} label="Verlauf wird geladen…" /></Card>
      ) : !activities.length ? (
        <Card>
          <EmptyState
            icon={<MessagesSquare />}
            title="Noch kein Kontakt"
            description={hasCompanies ? "Schreibe auf, wenn ihr eine Firma angeschrieben oder angerufen habt, damit alle den Stand kennen." : "Trage zuerst eine Firma ein. Danach haltet ihr hier jeden Kontakt fest."}
            action={mayEdit && data ? (hasCompanies
              ? <Button variant="primary" onClick={() => openLog()}>Kontakt erfassen</Button>
              : <Button variant="primary" onClick={openNew}>Firma hinzufügen</Button>) : undefined}
          />
        </Card>
      ) : (
        <>
          <CompanyFilterBar companies={data?.companies ?? []} viewerId={data?.viewerId ?? ""}>
            <Select<KindFilter>
              value={kindFilter}
              onChange={setKindFilter}
              options={[{ value: "all", label: "Jede Art" }, ...ACTIVITY_KINDS.map((kind) => ({ value: kind, label: ACTIVITY_LABELS[kind] }))]}
              aria-label="Art des Kontakts"
              variant="toolbar"
            />
            {peopleOptions.length > 2 ? (
              <Select value={personFilter} onChange={setPersonFilter} options={peopleOptions} placeholder="Von allen" aria-label="Eingetragen von" variant="toolbar" />
            ) : null}
          </CompanyFilterBar>
          {narrowed ? (
            <p className="sponsor-filter-note" role="status">
              {visible.length} von {activities.length} Einträgen
              <Button size="sm" variant="ghost" onClick={resetAll}>Filter zurücksetzen</Button>
            </p>
          ) : null}
          {!visible.length ? (
            <Card>
              <EmptyState size="sm" title="Keine passenden Einträge" description="Ändere die Suche oder die Filter." action={<Button onClick={resetAll}>Filter zurücksetzen</Button>} />
            </Card>
          ) : (
            days.map(([day, items]) => (
              <Section key={day} title={formatGermanDate(day)} count={items.length}>
                <Card flush clip>
                  <List>
                    {items.map((item) => (
                      <Row
                        className="sponsor-activity-row"
                        key={item.id}
                        leading={<Tile>{item.authorName.slice(0, 1).toLocaleUpperCase("de-DE")}</Tile>}
                        title={item.companyName}
                        subtitle={<><span>{item.summary}</span><span className="sponsor-activity-meta">{ACTIVITY_LABELS[item.kind]} · {item.authorName}</span></>}
                        onClick={() => openDetail(item.companyId)}
                      />
                    ))}
                  </List>
                </Card>
              </Section>
            ))
          )}
        </>
      )}
      {dialogs}
    </Page>
  );
}

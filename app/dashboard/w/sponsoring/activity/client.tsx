"use client";

import { MessagesSquare } from "lucide-react";
import { useMemo, useState } from "react";
import { Alert, Button, Card, EmptyState, Field, List, Page, Row, SearchSelect, Section, SkeletonRows, Tabs } from "@/components/kit";
import { useAccess } from "@/components/auth/AccessProvider";
import { useSponsoring } from "@/components/sponsoring/shared";
import { useSponsorDialogs } from "@/components/sponsoring/useDialogs";
import { ACTIVITY_KINDS, ACTIVITY_LABELS, type ActivityKind } from "@/features/sponsoring/schemas/sponsoring";
import type { SponsoringData } from "@/features/sponsoring/types";
import { formatGermanDate } from "@/lib/ui/calendar";

type KindFilter = "all" | ActivityKind;

export default function SponsoringActivityPage({ initialData }: { initialData: SponsoringData | null }) {
  const { can } = useAccess();
  const { data, error, loading, reload } = useSponsoring(initialData);
  const { openDetail, openLog, dialogs } = useSponsorDialogs(data, () => { void reload(); });
  const [companyFilter, setCompanyFilter] = useState("");
  const [kindFilter, setKindFilter] = useState<KindFilter>("all");
  const [personFilter, setPersonFilter] = useState("");

  const activities = useMemo(() => data?.activities ?? [], [data]);
  const companyOptions = useMemo(() => [
    { value: "", label: "Alle Firmen" },
    ...(data?.companies ?? []).map((company) => ({ value: company.id, label: company.name })),
  ], [data]);
  const peopleOptions = useMemo(() => [
    { value: "", label: "Alle Personen" },
    ...[...new Map(activities.map((item) => [item.authorId, item.authorName])).entries()]
      .map(([id, name]) => ({ value: id, label: name }))
      .sort((a, b) => a.label.localeCompare(b.label, "de")),
  ], [activities]);

  const scopedActivities = useMemo(() => activities.filter((item) =>
    (!companyFilter || item.companyId === companyFilter) && (!personFilter || item.authorId === personFilter),
  ), [activities, companyFilter, personFilter]);
  const kindCounts = useMemo(() => {
    const counts: Record<KindFilter, number> = { all: scopedActivities.length, email: 0, call: 0, meeting: 0, letter: 0, note: 0 };
    for (const item of scopedActivities) counts[item.kind] += 1;
    return counts;
  }, [scopedActivities]);
  const visibleActivities = useMemo(() => scopedActivities.filter((item) => kindFilter === "all" || item.kind === kindFilter), [scopedActivities, kindFilter]);

  /* Newest day first, as the server sends them. */
  const days = useMemo(() => {
    const groups = new Map<string, typeof visibleActivities>();
    for (const item of visibleActivities) groups.set(item.occurredOn, [...(groups.get(item.occurredOn) ?? []), item]);
    return [...groups.entries()];
  }, [visibleActivities]);

  return (
    <Page
      title="Verlauf"
      eyebrow="Sponsoring"
      description="Wer hat wann mit welcher Firma gesprochen oder geschrieben."
      aria-busy={loading}
      actions={can("sponsoring:edit") ? <Button variant="primary" onClick={() => openLog()} disabled={!data?.companies.length}><MessagesSquare aria-hidden="true" /> Kontakt erfassen</Button> : undefined}
    >
      {error ? <Alert tone="danger" action={<Button size="sm" onClick={() => { void reload(); }}>Erneut laden</Button>}>{error}</Alert> : null}
      {data ? (
        <p className="ui-muted sponsor-activity-count" role="status" aria-live="polite">
          {visibleActivities.length} {visibleActivities.length === 1 ? "Eintrag" : "Einträge"}
        </p>
      ) : null}
      {loading && !data ? (
        <Card flush><SkeletonRows rows={5} label="Verlauf wird geladen…" /></Card>
      ) : !activities.length ? (
        <Card>
          <EmptyState icon={<MessagesSquare />} title="Noch kein Kontakt" description="Schreibe auf, wenn ihr eine Firma angeschrieben oder angerufen habt, damit alle den Stand kennen." />
        </Card>
      ) : (
        <>
          <div className="ui-toolbar sponsor-activity-filters">
            <Field label="Firma">
              <SearchSelect value={companyFilter} onChange={setCompanyFilter} placeholder="Firma suchen …" options={companyOptions} />
            </Field>
            <Field label="Person">
              <SearchSelect value={personFilter} onChange={setPersonFilter} placeholder="Person suchen …" options={peopleOptions} />
            </Field>
            <Field label="Art" className="sponsor-activity-kind-filter">
              <Tabs
                label="Art des Kontakts"
                value={kindFilter}
                onChange={setKindFilter}
                items={[
                  { value: "all", label: "Alle", count: kindCounts.all },
                  ...ACTIVITY_KINDS.map((kind) => ({ value: kind, label: ACTIVITY_LABELS[kind], count: kindCounts[kind] })),
                ]}
              />
            </Field>
          </div>
          {!visibleActivities.length ? (
            <Card>
              <EmptyState size="sm" title="Keine passenden Einträge" description="Ändere die Firmen-, Art- oder Personenfilter." />
            </Card>
          ) : (
            days.map(([day, items]) => (
              <Section key={day} title={formatGermanDate(day)} count={items.length}>
                <Card flush clip>
                  <List>
                    {items.map((item) => (
                      <Row className="sponsor-activity-row" key={item.id} title={item.companyName} subtitle={`${ACTIVITY_LABELS[item.kind]} · ${item.summary}`} trailing={<span className="ui-muted">{item.authorName}</span>} onClick={() => openDetail(item.companyId)} />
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

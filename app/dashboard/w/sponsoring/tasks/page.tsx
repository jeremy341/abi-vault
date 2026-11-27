"use client";

import { ListChecks } from "lucide-react";
import { useMemo } from "react";
import { Alert, Button, Card, DateMark, EmptyState, List, Page, Row, Section, SkeletonRows } from "@/components/kit";
import { useAccess } from "@/components/auth/AccessProvider";
import { StatusBadge, daysUntil, needsAction, useSponsoring } from "@/components/sponsoring/shared";
import { useSponsorDialogs } from "@/components/sponsoring/useDialogs";

const parseDay = (iso: string) => new Date(`${iso}T00:00:00`);

export default function SponsoringTasksPage() {
  const { can } = useAccess();
  const { data, error, loading, reload } = useSponsoring();
  const { openDetail, openLog, dialogs } = useSponsorDialogs(data, () => { void reload(); });

  const groups = useMemo(() => {
    const tasks = (data?.companies ?? []).filter(needsAction);
    const dated = tasks.filter((item) => item.nextStepOn).sort((a, b) => a.nextStepOn.localeCompare(b.nextStepOn));
    return [
      { title: "Überfällig", items: dated.filter((item) => daysUntil(item.nextStepOn) < 0) },
      { title: "Diese Woche", items: dated.filter((item) => daysUntil(item.nextStepOn) >= 0 && daysUntil(item.nextStepOn) <= 7) },
      { title: "Später", items: dated.filter((item) => daysUntil(item.nextStepOn) > 7) },
      { title: "Ohne Termin", items: tasks.filter((item) => !item.nextStepOn) },
    ].filter((group) => group.items.length);
  }, [data]);

  return (
    <Page title="Aufgaben" eyebrow="Sponsoring" description="Die nächsten Schritte bei offenen Firmen, nach Datum." aria-busy={loading}>
      {error ? <Alert tone="danger" action={<Button size="sm" onClick={() => { void reload(); }}>Erneut laden</Button>}>{error}</Alert> : null}
      {loading && !data ? (
        <Card flush><SkeletonRows rows={4} label="Aufgaben werden geladen…" /></Card>
      ) : !groups.length ? (
        <Card>
          <EmptyState icon={<ListChecks />} title="Keine offenen Aufgaben" description="Trage bei einer Firma einen nächsten Schritt ein, zum Beispiel „Nachfassen per Telefon“ mit Datum." />
        </Card>
      ) : (
        groups.map((group) => (
          <Section key={group.title} title={group.title} count={group.items.length}>
            <Card flush clip>
              <List>
                {group.items.map((item) => {
                  const days = item.nextStepOn ? daysUntil(item.nextStepOn) : null;
                  return (
                    <Row
                      key={item.id}
                      leading={item.nextStepOn ? <DateMark date={parseDay(item.nextStepOn)} /> : undefined}
                      title={item.nextStep || "Nächster Schritt offen"}
                      subtitle={`${item.name}${item.ownerName ? ` · ${item.ownerName}` : ""}`}
                      trailing={<>{days !== null && days < 0 ? <span className="ui-muted">{-days} Tage drüber</span> : null}<StatusBadge status={item.status} /></>}
                      actions={can("sponsoring:edit") ? <Button size="sm" onClick={() => openLog(item.id)}>Erledigt</Button> : undefined}
                      onClick={() => openDetail(item.id)}
                    />
                  );
                })}
              </List>
            </Card>
          </Section>
        ))
      )}
      {dialogs}
    </Page>
  );
}

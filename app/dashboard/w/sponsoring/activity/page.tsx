"use client";

import { MessagesSquare } from "lucide-react";
import { useMemo } from "react";
import { Alert, Button, Card, EmptyState, List, Page, Row, Section, SkeletonRows } from "@/components/kit";
import { useAccess } from "@/components/auth/AccessProvider";
import { useSponsoring } from "@/components/sponsoring/shared";
import { useSponsorDialogs } from "@/components/sponsoring/useDialogs";
import { ACTIVITY_LABELS } from "@/features/sponsoring/schemas/sponsoring";
import { formatGermanDate } from "@/lib/ui/calendar";

export default function SponsoringActivityPage() {
  const { can } = useAccess();
  const { data, error, loading, reload } = useSponsoring();
  const { openDetail, openLog, dialogs } = useSponsorDialogs(data, () => { void reload(); });

  /* Newest day first, as the server sends them. */
  const days = useMemo(() => {
    const groups = new Map<string, NonNullable<typeof data>["activities"]>();
    for (const item of data?.activities ?? []) groups.set(item.occurredOn, [...(groups.get(item.occurredOn) ?? []), item]);
    return [...groups.entries()];
  }, [data]);

  return (
    <Page
      title="Verlauf"
      eyebrow="Sponsoring"
      description="Wer hat wann mit welcher Firma gesprochen oder geschrieben."
      aria-busy={loading}
      actions={can("sponsoring:edit") ? <Button variant="primary" onClick={() => openLog()} disabled={!data?.companies.length}><MessagesSquare aria-hidden="true" /> Kontakt erfassen</Button> : undefined}
    >
      {error ? <Alert tone="danger" action={<Button size="sm" onClick={() => { void reload(); }}>Erneut laden</Button>}>{error}</Alert> : null}
      {loading && !data ? (
        <Card flush><SkeletonRows rows={5} label="Verlauf wird geladen…" /></Card>
      ) : !days.length ? (
        <Card>
          <EmptyState icon={<MessagesSquare />} title="Noch kein Kontakt" description="Schreibe auf, wenn ihr eine Firma angeschrieben oder angerufen habt, damit alle den Stand kennen." />
        </Card>
      ) : (
        days.map(([day, items]) => (
          <Section key={day} title={formatGermanDate(day)}>
            <Card flush clip>
              <List>
                {items.map((item) => (
                  <Row key={item.id} title={item.companyName} subtitle={`${ACTIVITY_LABELS[item.kind]} · ${item.summary}`} trailing={<span className="ui-muted">{item.authorName}</span>} onClick={() => openDetail(item.companyId)} />
                ))}
              </List>
            </Card>
          </Section>
        ))
      )}
      {dialogs}
    </Page>
  );
}

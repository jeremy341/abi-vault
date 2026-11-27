"use client";

import { MessagesSquare, Plus } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { Alert, Bars, Button, Card, DateMark, EmptyState, Hero, List, Page, Row, SkeletonRows } from "@/components/kit";
import { useAccess } from "@/components/auth/AccessProvider";
import { StatusBadge, daysUntil, euroOrDash, needsAction, useSponsoring } from "@/components/sponsoring/shared";
import { useSponsorDialogs } from "@/components/sponsoring/useDialogs";
import { ACTIVITY_LABELS, SPONSOR_STATUSES, SPONSOR_STATUS_LABELS } from "@/features/sponsoring/schemas/sponsoring";
import { formatEuro } from "@/lib/ledger/format";

const parseDay = (iso: string) => new Date(`${iso}T00:00:00`);

export default function SponsoringOverviewPage() {
  const { can } = useAccess();
  const { data, error, loading, reload } = useSponsoring();
  const { openDetail, openNew, openLog, dialogs } = useSponsorDialogs(data, () => { void reload(); });

  const figures = useMemo(() => {
    const companies = data?.companies ?? [];
    const sum = (status: string[]) => companies.filter((item) => status.includes(item.status)).reduce((total, item) => total + (item.pledgedMinor ?? 0), 0);
    const open = companies.filter((item) => ["contacted", "replied", "negotiating"].includes(item.status));
    const tasks = companies.filter(needsAction).filter((item) => item.nextStepOn).sort((a, b) => a.nextStepOn.localeCompare(b.nextStepOn));
    return {
      pledged: sum(["pledged", "paid"]),
      paid: sum(["paid"]),
      paidCount: companies.filter((item) => item.status === "paid").length,
      pledgedCount: companies.filter((item) => item.status === "pledged" || item.status === "paid").length,
      open: open.length,
      overdue: tasks.filter((item) => daysUntil(item.nextStepOn) < 0).length,
      next: tasks.slice(0, 5),
      total: companies.length,
    };
  }, [data]);

  const mayEdit = can("sponsoring:edit");
  const pipeline = SPONSOR_STATUSES.map((status) => {
    const count = (data?.companies ?? []).filter((item) => item.status === status).length;
    return { name: SPONSOR_STATUS_LABELS[status].label, detail: undefined, share: figures.total ? Math.round((count / figures.total) * 100) : 0, value: count, tone: undefined };
  });

  return (
    <Page
      title="Übersicht"
      eyebrow="Sponsoring"
      aria-busy={loading}
      actions={mayEdit ? (
        <>
          <Button variant="primary" onClick={openNew}><Plus aria-hidden="true" /> Firma hinzufügen</Button>
          <Button onClick={() => openLog()} disabled={!data?.companies.length}><MessagesSquare aria-hidden="true" /> Kontakt erfassen</Button>
        </>
      ) : undefined}
    >
      {error ? <Alert tone="danger" action={<Button size="sm" onClick={() => { void reload(); }}>Erneut laden</Button>}>{error}</Alert> : null}

      {loading && !data ? (
        <Card flush><SkeletonRows rows={4} label="Sponsoring wird geladen…" /></Card>
      ) : data ? (
        <>
          <Hero
            label="Zugesagt insgesamt"
            value={formatEuro(figures.pledged)}
            facts={[
              { label: "Bezahlt", value: formatEuro(figures.paid), detail: `${figures.paidCount} von ${figures.pledgedCount} Zusagen` },
              { label: "Im Gespräch", value: String(figures.open), detail: "Angeschrieben, noch nicht entschieden" },
              { label: "Überfällig", value: String(figures.overdue), tone: figures.overdue ? "danger" : undefined, detail: figures.overdue ? "Nächste Schritte" : "Nichts überfällig", href: "/dashboard/w/sponsoring/tasks" },
            ]}
          />

          {data.companies.length === 0 ? (
            <Card>
              <EmptyState
                title="Noch keine Firma"
                description="Trage Firmen ein, die ihr anfragen wollt. Danach seht ihr hier, wer schon geantwortet hat und was zugesagt ist."
                action={mayEdit ? <Button variant="primary" onClick={openNew}>Firma hinzufügen</Button> : undefined}
              />
            </Card>
          ) : (
            <div className="ui-split">
              <div className="ui-stack">
                <Card title="Als Nächstes" actions={<Link className="ui-link" href="/dashboard/w/sponsoring/tasks">Alle Aufgaben</Link>} flush clip>
                  {figures.next.length ? (
                    <List>
                      {figures.next.map((item) => {
                        const days = daysUntil(item.nextStepOn);
                        return (
                          <Row
                            key={item.id}
                            leading={<DateMark date={parseDay(item.nextStepOn)} />}
                            title={item.name}
                            subtitle={item.nextStep || "Nächster Schritt offen"}
                            trailing={<span className="ui-muted">{days < 0 ? `${-days} Tage drüber` : days === 0 ? "Heute" : `in ${days} Tagen`}</span>}
                            onClick={() => openDetail(item.id)}
                          />
                        );
                      })}
                    </List>
                  ) : (
                    <p className="ui-muted ui-pad">Keine Termine. Trage bei einer Firma einen nächsten Schritt mit Datum ein.</p>
                  )}
                </Card>
                <Card title="Zuletzt" actions={<Link className="ui-link" href="/dashboard/w/sponsoring/activity">Ganzer Verlauf</Link>} flush clip>
                  {data.activities.length ? (
                    <List>
                      {data.activities.slice(0, 5).map((item) => (
                        <Row key={item.id} title={item.companyName} subtitle={`${ACTIVITY_LABELS[item.kind]} · ${item.summary}`} trailing={<span className="ui-muted">{item.authorName}</span>} onClick={() => openDetail(item.companyId)} />
                      ))}
                    </List>
                  ) : (
                    <p className="ui-muted ui-pad">Noch kein Kontakt eingetragen.</p>
                  )}
                </Card>
              </div>
              <div className="ui-stack">
                <Card title="Stand der Firmen" description={`${figures.total} Firmen`}>
                  <Bars label="Firmen nach Stand" items={pipeline} />
                </Card>
                <Card title="Größte Zusagen" flush clip>
                  <List>
                    {[...data.companies].filter((item) => item.pledgedMinor).sort((a, b) => (b.pledgedMinor ?? 0) - (a.pledgedMinor ?? 0)).slice(0, 4).map((item) => (
                      <Row key={item.id} title={item.name} trailing={<><span className="ui-amount">{euroOrDash(item.pledgedMinor)}</span><StatusBadge status={item.status} /></>} onClick={() => openDetail(item.id)} />
                    ))}
                  </List>
                  {data.companies.some((item) => item.pledgedMinor) ? null : <p className="ui-muted ui-pad">Noch keine Zusage.</p>}
                </Card>
              </div>
            </div>
          )}
        </>
      ) : null}
      {dialogs}
    </Page>
  );
}

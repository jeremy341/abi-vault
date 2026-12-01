"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Bars, Button, Card, DateMark, EmptyState, GoalLine, Hero, List, Metric, Metrics, Page, Ratio, Row, SkeletonRows, type Tone } from "@/components/kit";
import { useAccess } from "@/components/auth/AccessProvider";
import { GoalDialog } from "@/components/sponsoring/GoalDialog";
import { StatusBadge, daysUntil, euroOrDash, needsAction, useSponsoring } from "@/components/sponsoring/shared";
import { useSponsorDialogs } from "@/components/sponsoring/useDialogs";
import { ACTIVITY_LABELS, SPONSOR_STATUSES, SPONSOR_STATUS_LABELS } from "@/features/sponsoring/schemas/sponsoring";
import { formatEuro } from "@/lib/ledger/format";
import { formatGermanDate, todayIso } from "@/lib/ui/calendar";
import { getSponsoringGoal } from "@/features/sponsoring/actions/goal";
import type { SponsoringGoal } from "@/features/sponsoring/schemas/goal";
import { activeMembers, goalProgress, monthlyPledges, paymentFigures, sponsoringRates } from "./figures";

type GoalState =
  | { status: "loading" }
  | { status: "ready"; goal: SponsoringGoal | null }
  | { status: "error" };

const parseDay = (iso: string) => new Date(`${iso}T00:00:00`);

export function SponsoringOverview() {
  const { can } = useAccess();
  const { data, error, loading, reload } = useSponsoring();
  const { openDetail, openNew, openLog, dialogs } = useSponsorDialogs(data, () => { void reload(); });
  const [goalState, setGoalState] = useState<GoalState>({ status: "loading" });
  const [goalDialogOpen, setGoalDialogOpen] = useState(false);
  const [goalRound, setGoalRound] = useState(0);

  const reloadGoal = useCallback(() => {
    setGoalState({ status: "loading" });
    setGoalRound((round) => round + 1);
  }, []);

  useEffect(() => {
    let active = true;
    getSponsoringGoal().then((result) => {
      if (!active) return;
      if (!result.ok) { setGoalState({ status: "error" }); return; }
      setGoalState({ status: "ready", goal: result.goal });
    }).catch(() => {
      if (active) setGoalState({ status: "error" });
    });
    return () => { active = false; };
  }, [goalRound]);

  const today = todayIso();
  const figures = useMemo(() => {
    const companies = data?.companies ?? [];
    const payments = paymentFigures(companies);
    const open = companies.filter((company) => ["contacted", "replied", "negotiating"].includes(company.status));
    const tasks = companies.filter(needsAction).filter((company) => company.nextStepOn)
      .sort((a, b) => a.nextStepOn.localeCompare(b.nextStepOn));
    return {
      ...payments,
      unpaidPledged: Math.max(0, payments.pledged - payments.reported),
      open: open.length,
      overdue: tasks.filter((company) => daysUntil(company.nextStepOn) < 0).length,
      next: tasks.slice(0, 5),
      total: companies.length,
      latestPledges: [...companies]
        .filter((company) => company.pledgedMinor)
        .sort((a, b) => (b.pledgedMinor ?? 0) - (a.pledgedMinor ?? 0))
        .slice(0, 4),
      monthly: monthlyPledges(companies, new Date(`${today}T12:00:00`)),
      rates: sponsoringRates(companies),
      active: activeMembers(data?.activities ?? [], today),
    };
  }, [data, today]);

  const mayReconcile = can("viewOperationalTransactions") && data?.ledgerAccess === "ready";
  const ledgerUnavailable = can("viewOperationalTransactions") && data?.ledgerAccess === "unavailable";
  const mayEdit = can("sponsoring:edit");
  const mayManage = can("sponsoring:manage");
  const goal = goalState.status === "ready" ? goalState.goal : null;
  const progress = goal ? goalProgress(figures.pledged, goal.amountMinor) : null;
  const pipeline = SPONSOR_STATUSES.map((status) => {
    const count = (data?.companies ?? []).filter((company) => company.status === status).length;
    return {
      name: SPONSOR_STATUS_LABELS[status].label,
      share: figures.total ? Math.round((count / figures.total) * 100) : 0,
      value: count,
    };
  });
  const monthlyBars = figures.monthly.map((month) => ({
    name: month.name,
    detail: month.detail,
    share: month.share,
    value: formatEuro(month.amountMinor),
  }));
  const activeBars = figures.active.map((member) => ({
    name: member.name,
    share: member.share,
    value: String(member.count),
  }));
  const deadlineDays = goal?.deadline ? daysUntil(goal.deadline) : null;
  const deadlineDetail = deadlineDays === null
    ? "Frist ist optional"
    : deadlineDays < 0
      ? `${-deadlineDays} Tage überfällig`
      : deadlineDays === 0
        ? "Heute fällig"
        : `Noch ${deadlineDays} Tage`;
  const deadlineTone: Tone | undefined = deadlineDays === null ? undefined : deadlineDays < 0 ? "danger" : deadlineDays === 0 ? "warning" : undefined;
  const goalDetail = progress?.exceededMinor
    ? `Ziel um ${formatEuro(progress.exceededMinor)} übertroffen`
    : progress?.reached
      ? "Ziel erreicht"
      : progress
        ? `Noch ${formatEuro(progress.missingMinor)} bis ${formatEuro(goal?.amountMinor ?? 0)}`
        : "";

  return (
    <Page
      title="Übersicht"
      eyebrow="Sponsoring"
      aria-busy={loading || goalState.status === "loading"}
      actions={(
        <>
          {mayManage && goalState.status === "ready" ? (
            <Button onClick={() => setGoalDialogOpen(true)}>
              {goal ? "Ziel ändern" : "Sponsoring-Ziel festlegen"}
            </Button>
          ) : null}
          {mayEdit ? (
            <>
              <Button variant="primary" onClick={openNew}>Firma hinzufügen</Button>
              <Button onClick={() => openLog()} disabled={!data?.companies.length}>Kontakt erfassen</Button>
            </>
          ) : null}
        </>
      )}
    >
      {error ? (
        <Alert tone="danger" action={<Button size="sm" onClick={() => { void reload(); }}>Erneut laden</Button>}>
          {error}
        </Alert>
      ) : null}
      {goalState.status === "error" ? (
        <Alert tone="danger" action={<Button size="sm" onClick={reloadGoal}>Erneut laden</Button>}>
          Das Sponsoring-Ziel konnte nicht geladen werden.
        </Alert>
      ) : null}

      {loading && !data ? (
        <Card flush><SkeletonRows rows={4} label="Sponsoring wird geladen …" /></Card>
      ) : data ? (
        <>
          <Hero
            label="Zugesagt insgesamt"
            value={formatEuro(figures.pledged)}
            facts={[
              ...(mayReconcile ? [{
                label: "In Finanzen gebucht", value: formatEuro(figures.booked), detail: "Summe der verknüpften, aktiven Einnahmen",
              }] : []),
              ...(goal ? [
                { label: "Ziel", value: formatEuro(goal.amountMinor), detail: "Gemeinsames Klassenziel" },
                { label: "Frist", value: goal.deadline ? formatGermanDate(goal.deadline) : "Keine Frist", detail: deadlineDetail, tone: deadlineTone },
              ] : []),
              { label: "Im Gespräch", value: String(figures.open), detail: "Angeschrieben bis verhandelt" },
              { label: "Überfällig", value: String(figures.overdue), tone: figures.overdue ? "danger" : undefined, detail: figures.overdue ? "Nächste Schritte" : "Nichts überfällig", href: "/dashboard/w/sponsoring/tasks" },
            ]}
          >
            <div className="sponsoring-overview-hero-lines">
              {goal && progress ? (
                <GoalLine title="Fortschritt zum Ziel" progress={progress.percent} detail={goalDetail} />
              ) : goalState.status === "ready" ? (
                <p className="sponsoring-overview-goal-hint">
                  {mayManage
                    ? "Lege ein gemeinsames Ziel fest, um Zusagen und Frist im Blick zu behalten."
                    : "Noch kein gemeinsames Sponsoring-Ziel festgelegt. Die Leitung kann eines ergänzen."}
                </p>
              ) : (
                <p className="sponsoring-overview-goal-hint" role="status">
                  {goalState.status === "loading" ? "Sponsoring-Ziel wird geladen …" : "Das Sponsoring-Ziel ist gerade nicht verfügbar."}
                </p>
              )}
              <div className="sponsoring-overview-payment-split">
                <span className="ui-label-muted">Zahlungsstand laut Sponsoring</span>
                <Ratio
                  a={{ label: "Als bezahlt gemeldet", amount: figures.reported, text: formatEuro(figures.reported) }}
                  b={{ label: "Noch nicht als bezahlt gemeldet", amount: figures.unpaidPledged, text: formatEuro(figures.unpaidPledged) }}
                />
              </div>
            </div>
          </Hero>

          {ledgerUnavailable ? (
            <Alert tone="warning" action={<Button size="sm" onClick={reload}>Erneut laden</Button>}>
              Die gebuchten Beträge konnten nicht geladen werden. Die Zusagen sind davon unabhängig.
            </Alert>
          ) : null}
          {mayReconcile && figures.unmatched.length ? (
            <Card title="Zahlungen prüfen" description="Nur Firmen ohne passende aktive Buchung oder mit abweichendem Betrag oder Zahlungsstand." flush>
              <details className="ui-pad">
                <summary className="ui-link">{figures.unmatched.length} {figures.unmatched.length === 1 ? "Firma anzeigen" : "Firmen anzeigen"}</summary>
                <List>
                  {figures.unmatched.map((item) => (
                    <Row key={item.id} title={item.name}
                      subtitle={item.status === "paid" ? `Als bezahlt gemeldet: ${euroOrDash(item.pledgedMinor)}` : "Nicht als bezahlt gemeldet"}
                      trailing={item.booking?.state === "booked" ? `Gebucht: ${formatEuro(item.booking.amountMinor)}` : "Keine aktive Buchung"}
                      onClick={() => openDetail(item.id)}
                    />
                  ))}
                </List>
              </details>
            </Card>
          ) : null}
          <div className="sponsoring-overview-primary">
            <Card title="Als Nächstes" actions={<Link className="ui-link" href="/dashboard/w/sponsoring/tasks">Alle Aufgaben</Link>} flush clip>
              {figures.next.length ? (
                <List>
                  {figures.next.map((item) => {
                    const days = daysUntil(item.nextStepOn);
                    return (
                      <Row
                        key={item.id}
                        className="sponsor-overview-company-row"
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
                <p className="ui-muted ui-pad">Keine fälligen Schritte. Trage bei einer Firma einen nächsten Schritt mit Datum ein.</p>
              )}
            </Card>

            <section className="sponsoring-overview-widgets" aria-label="Sponsoring-Kennzahlen">
              <Card title="Zusagen pro Monat" description="Nach letztem Aktualisierungsmonat der Firma">
                <Bars label="Zugesagte Beträge pro Monat" items={monthlyBars} />
              </Card>
              <Card title="Aktivste Mitglieder" description="Kontakte in den letzten 30 Tagen">
                {activeBars.length
                  ? <Bars label="Kontakte nach Mitglied in den letzten 30 Tagen" items={activeBars} />
                  : <p className="ui-muted">Noch keine Kontakte in den letzten 30 Tagen.</p>}
              </Card>
              <Card title="Kennzahlen" description="Bezugsgröße: angeschriebene Firmen">
                <Metrics className="sponsoring-overview-rates">
                  <Metric
                    label="Antwortquote"
                    value={`${figures.rates.answerRatePercent} %`}
                    detail={figures.rates.contactedCount
                      ? `${figures.rates.repliedCount} von ${figures.rates.contactedCount} Firmen haben geantwortet`
                      : "Noch keine Firma angeschrieben"}
                  />
                  <Metric
                    label="Erfolgsquote"
                    value={`${figures.rates.successRatePercent} %`}
                    detail={figures.rates.contactedCount
                      ? `${figures.rates.successfulCount} Zusagen aus ${figures.rates.contactedCount} Firmen`
                      : "Noch keine Firma angeschrieben"}
                  />
                  <Metric
                    label="Ø Zusage"
                    value={figures.rates.averagePledgeMinor === null ? "–" : formatEuro(figures.rates.averagePledgeMinor)}
                    detail={figures.rates.averagePledgeMinor === null ? "Noch keine Zusagen" : "Durchschnitt aus zugesagten Firmen"}
                  />
                </Metrics>
              </Card>
            </section>
          </div>

          <div className="sponsoring-overview-lower">
            <Card title="Zuletzt" actions={<Link className="ui-link" href="/dashboard/w/sponsoring/activity">Ganzer Verlauf</Link>} flush clip>
              {data.activities.length ? (
                <List>
                  {data.activities.slice(0, 5).map((item) => (
                    <Row
                      key={item.id}
                      className="sponsor-overview-company-row"
                      title={item.companyName}
                      subtitle={`${ACTIVITY_LABELS[item.kind]} · ${item.summary}`}
                      trailing={<span className="ui-muted">{item.authorName}</span>}
                      onClick={() => openDetail(item.companyId)}
                    />
                  ))}
                </List>
              ) : (
                <p className="ui-muted ui-pad">Noch kein Kontakt eingetragen.</p>
              )}
            </Card>
            <Card title="Stand der Firmen" description={`${figures.total} Firmen`}>
              {figures.total ? (
                <Bars label="Firmen nach Stand" items={pipeline} />
              ) : (
                <EmptyState
                  size="sm"
                  title="Noch keine Firma"
                  description="Trage Firmen ein, die ihr anfragen wollt."
                  action={mayEdit ? <Button variant="primary" onClick={openNew}>Firma hinzufügen</Button> : undefined}
                />
              )}
            </Card>
            <Card title="Größte Zusagen" flush clip>
              {figures.latestPledges.length ? (
                <List>
                  {figures.latestPledges.map((item) => (
                    <Row
                      key={item.id}
                      className="sponsor-overview-company-row"
                      title={item.name}
                      trailing={<><span className="ui-amount">{euroOrDash(item.pledgedMinor)}</span><StatusBadge status={item.status} /></>}
                      onClick={() => openDetail(item.id)}
                    />
                  ))}
                </List>
              ) : (
                <p className="ui-muted ui-pad">Noch keine Zusage.</p>
              )}
            </Card>
          </div>
        </>
      ) : null}

      {goalDialogOpen && goalState.status === "ready" ? (
        <GoalDialog
          goal={goalState.goal}
          onClose={() => setGoalDialogOpen(false)}
          onSaved={(savedGoal) => setGoalState({ status: "ready", goal: savedGoal })}
        />
      ) : null}
      {dialogs}
    </Page>
  );
}

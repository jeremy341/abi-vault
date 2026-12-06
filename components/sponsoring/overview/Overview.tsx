"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Bars, Button, Card, EmptyState, GoalLine, Hero, List, Metric, Metrics, Page, Ratio, Row, SkeletonRows, Tile, type Tone } from "@/components/kit";
import { useAccess } from "@/components/auth/AccessProvider";
import { GoalDialog } from "@/components/sponsoring/GoalDialog";
import { StatusLegend } from "@/components/sponsoring/StatusLegend";
import { StatusBadge, daysUntil, euroOrDash, useSponsoring } from "@/components/sponsoring/shared";
import { useSponsorDialogs } from "@/components/sponsoring/useDialogs";
import { ACTIVITY_LABELS, SPONSOR_STATUSES, SPONSOR_STATUS_LABELS } from "@/features/sponsoring/schemas/sponsoring";
import { formatEuro } from "@/lib/ledger/format";
import { berlinDay } from "@/features/sponsoring/berlin";
import { formatGermanDate } from "@/lib/ui/calendar";
import { getSponsoringGoal } from "@/features/sponsoring/actions/goal";
import type { SponsoringGoal } from "@/features/sponsoring/schemas/goal";
import type { SponsoringData } from "@/features/sponsoring/types";
import { attentionItems, attentionLabel, setupSteps, type AttentionItem } from "./attention";
import { FirstSteps } from "./FirstSteps";
import { activeMembers, goalProgress, monthlyPledges, paymentFigures, sponsoringRates } from "./figures";

type GoalState =
  | { status: "loading" }
  | { status: "ready"; goal: SponsoringGoal | null }
  | { status: "error" };

type InitialGoal = Awaited<ReturnType<typeof getSponsoringGoal>>;

/* How many rows "Diese Woche" shows before it has to be opened. */
const ATTENTION_LIMIT = 5;

export function SponsoringOverview({ initialData, initialGoal, templateCount }: { initialData: SponsoringData | null; initialGoal: InitialGoal; templateCount: number | null }) {
  const { can } = useAccess();
  const { data, error, loading, reload } = useSponsoring(initialData);
  const { openDetail, openNew, openLog, openDone, openPlan, dialogs } = useSponsorDialogs(data, () => { void reload(); });
  const [goalState, setGoalState] = useState<GoalState>(() => initialGoal.ok
    ? { status: "ready", goal: initialGoal.goal }
    : { status: "error" });
  const [goalDialogOpen, setGoalDialogOpen] = useState(false);
  const [goalRound, setGoalRound] = useState(0);
  const [showAll, setShowAll] = useState(false);

  const reloadGoal = useCallback(() => {
    setGoalState({ status: "loading" });
    setGoalRound((round) => round + 1);
  }, []);

  useEffect(() => {
    if (goalRound === 0) return;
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

  const today = berlinDay();
  const figures = useMemo(() => {
    const companies = data?.companies ?? [];
    const sum = (statuses: string[], field: "pledgedMinor" | "askedMinor" = "pledgedMinor") => companies
      .filter((company) => statuses.includes(company.status))
      .reduce((total, company) => total + (company[field] ?? 0), 0);
    const talking = ["contacted", "replied", "negotiating"];
    const payments = paymentFigures(companies);
    return {
      ...payments,
      unpaidPledged: Math.max(0, payments.pledged - payments.reported),
      talking: companies.filter((company) => talking.includes(company.status)).length,
      asked: sum(talking, "askedMinor"),
      total: companies.length,
      attention: attentionItems(companies, today),
      largest: [...companies]
        .filter((company) => company.pledgedMinor && (company.status === "pledged" || company.status === "paid"))
        .sort((a, b) => (b.pledgedMinor ?? 0) - (a.pledgedMinor ?? 0))
        .slice(0, 4),
      rates: sponsoringRates(companies),
      monthly: monthlyPledges(companies, new Date(`${today}T12:00:00`)),
      active: activeMembers(data?.activities ?? [], today),
    };
  }, [data, today]);

  /* Booked figures come from Finanzen and only reach people who may see its bookings. */
  const mayReconcile = can("viewOperationalTransactions") && data?.ledgerAccess === "ready";
  const ledgerUnavailable = can("viewOperationalTransactions") && data?.ledgerAccess === "unavailable";
  const mayEdit = can("sponsoring:edit");
  const mayManage = can("sponsoring:manage");
  const goal = goalState.status === "ready" ? goalState.goal : null;
  const progress = goal ? goalProgress(figures.pledged, goal.amountMinor) : null;
  const steps = data ? setupSteps({
    hasGoal: goalState.status === "ready" ? goalState.goal !== null : null,
    packageCount: data.packages.filter((item) => item.archivedAt === null).length,
    companyCount: data.companies.length,
    templateCount,
  }) : [];
  const setupOpen = steps.some((step) => !step.done);
  const started = Boolean(data?.companies.length);
  const pipeline = SPONSOR_STATUSES.map((status) => {
    const count = (data?.companies ?? []).filter((company) => company.status === status).length;
    return {
      name: SPONSOR_STATUS_LABELS[status].label,
      share: figures.total ? Math.round((count / figures.total) * 100) : 0,
      value: count,
    };
  });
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
    ? `Ziel von ${formatEuro(goal?.amountMinor ?? 0)} um ${formatEuro(progress.exceededMinor)} übertroffen`
    : progress?.reached
      ? `Ziel von ${formatEuro(goal?.amountMinor ?? 0)} erreicht`
      : progress
        ? `Noch ${formatEuro(progress.missingMinor)} bis ${formatEuro(goal?.amountMinor ?? 0)}`
        : "";
  const monthlyBars = figures.monthly.map((month) => ({
    name: month.name,
    detail: month.detail,
    share: month.share,
    value: formatEuro(month.amountMinor),
  }));
  const attention = showAll ? figures.attention : figures.attention.slice(0, ATTENTION_LIMIT);

  function attentionAction({ company, reason }: AttentionItem) {
    if (!mayEdit) return undefined;
    if (reason === "overdue" || reason === "due") {
      return <Button size="sm" onClick={() => openDone(company.id)} aria-label={`Erledigt: ${company.nextStep || "Nächster Schritt"} bei ${company.name}`}>Erledigt</Button>;
    }
    if (reason === "quiet" || reason === "unplanned") {
      return <Button size="sm" onClick={() => openPlan(company.id)} aria-label={`Nächsten Schritt bei ${company.name} planen`}>Planen</Button>;
    }
    return <Button size="sm" onClick={() => openDetail(company.id)} aria-label={`${company.name} öffnen`}>Öffnen</Button>;
  }

  return (
    <Page
      className="sponsoring-overview-page"
      title="Übersicht"
      eyebrow="Sponsoring"
      description="Hier seht ihr, wie viel Geld Firmen euch zugesagt haben, was als Nächstes zu tun ist und wer sich worum kümmert."
      aria-busy={loading || goalState.status === "loading"}
      actions={mayEdit && started ? (
        <>
          <Button variant="primary" onClick={() => openLog()}>Kontakt erfassen</Button>
          <Button onClick={openNew}>Firma hinzufügen</Button>
        </>
      ) : undefined}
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
      ) : data && !started ? (
        <FirstSteps title="Erste Schritte" steps={steps} onGoal={() => setGoalDialogOpen(true)} onCompany={openNew} />
      ) : data ? (
        <>
          <Hero
            label="Zugesagt insgesamt"
            value={formatEuro(figures.pledged)}
            facts={[
              ...(mayReconcile ? [{ label: "In Finanzen gebucht", value: formatEuro(figures.booked), detail: "Summe der verknüpften, aktiven Einnahmen" }] : []),
              ...(goal?.deadline ? [{ label: "Frist", value: formatGermanDate(goal.deadline), detail: deadlineDetail, tone: deadlineTone }] : []),
              { label: "Im Gespräch", value: String(figures.talking), detail: "Angeschrieben bis verhandelt" },
              { label: "Dort angefragt", value: formatEuro(figures.asked), detail: "Noch nicht zugesagt" },
            ]}
          >
            <div className="sponsoring-overview-hero-lines">
              {goal && progress ? (
                <GoalLine title="Fortschritt zum Ziel" progress={progress.percent} detail={goalDetail} />
              ) : goalState.status === "ready" ? (
                <p className="sponsoring-overview-goal-hint">
                  {mayManage ? "Noch kein gemeinsames Ziel festgelegt." : "Noch kein gemeinsames Ziel. Die Leitung kann eines ergänzen."}
                </p>
              ) : (
                <p className="sponsoring-overview-goal-hint" role="status">
                  {goalState.status === "loading" ? "Sponsoring-Ziel wird geladen …" : "Das Sponsoring-Ziel ist gerade nicht verfügbar."}
                </p>
              )}
              {figures.pledged > 0 ? (
                <div className="sponsoring-overview-payment-split">
                  <Ratio
                    a={{ label: "Als bezahlt gemeldet", amount: figures.reported, text: formatEuro(figures.reported) }}
                    b={{ label: "Noch nicht als bezahlt gemeldet", amount: figures.unpaidPledged, text: formatEuro(figures.unpaidPledged) }}
                  />
                </div>
              ) : null}
              {mayManage && goalState.status === "ready" ? (
                <div className="ui-hero-actions">
                  <Button size="sm" onClick={() => setGoalDialogOpen(true)}>{goal ? "Ziel ändern" : "Ziel festlegen"}</Button>
                </div>
              ) : null}
            </div>
          </Hero>

          {ledgerUnavailable ? (
            <Alert tone="warning" action={<Button size="sm" onClick={reload}>Erneut laden</Button>}>
              Die gebuchten Beträge konnten nicht geladen werden. Die Zusagen sind davon unabhängig.
            </Alert>
          ) : null}
          {mayReconcile && figures.unmatched.length ? (
            <Card title="Zahlungen prüfen" description="Firmen ohne passende aktive Buchung, mit abweichendem Zahlungsstand oder mit mehrfach zugeordneter Buchung." flush>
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
            <Card
              title="Diese Woche"
              count={figures.attention.length || undefined}
              actions={<Link className="ui-link sponsoring-overview-link" href="/dashboard/w/sponsoring/tasks">Alle Aufgaben</Link>}
              flush
              clip
              footer={figures.attention.length > ATTENTION_LIMIT ? (
                <Button size="sm" variant="ghost" onClick={() => setShowAll((value) => !value)} aria-expanded={showAll}>
                  {showAll ? "Weniger anzeigen" : `Alle ${figures.attention.length} anzeigen`}
                </Button>
              ) : undefined}
            >
              {attention.length ? (
                <List>
                  {attention.map((item) => (
                    <Row
                      key={item.company.id}
                      className="sponsor-attention-row"
                      title={item.company.name}
                      subtitle={(
                        <>
                          <span className="sponsor-attention-reason" data-reason={item.reason}>{attentionLabel(item)}</span>
                          {(item.reason === "overdue" || item.reason === "due") && item.company.nextStep ? <span> · {item.company.nextStep}</span> : null}
                        </>
                      )}
                      onClick={() => openDetail(item.company.id)}
                      actions={attentionAction(item)}
                    />
                  ))}
                </List>
              ) : (
                <EmptyState size="sm" title="Alles im Griff" description="Nichts ist fällig, und kein offenes Gespräch wartet auf euch." />
              )}
            </Card>

            <div className="sponsoring-overview-side">
              {setupOpen ? <FirstSteps title="Noch einzurichten" onlyOpen steps={steps} onGoal={() => setGoalDialogOpen(true)} onCompany={openNew} /> : null}
              <Card title="Zuletzt" actions={<Link className="ui-link sponsoring-overview-link" href="/dashboard/w/sponsoring/activity">Ganzer Verlauf</Link>} flush clip>
                {data.activities.length ? (
                  <List>
                    {data.activities.slice(0, 4).map((item) => (
                      <Row
                        key={item.id}
                        className="sponsor-overview-company-row"
                        leading={<Tile>{item.authorName.slice(0, 1).toLocaleUpperCase("de-DE")}</Tile>}
                        title={item.companyName}
                        subtitle={`${ACTIVITY_LABELS[item.kind]} · ${formatGermanDate(item.occurredOn)} · ${item.summary}`}
                        onClick={() => openDetail(item.companyId)}
                      />
                    ))}
                  </List>
                ) : (
                  <p className="ui-muted ui-pad">Noch kein Kontakt eingetragen.</p>
                )}
              </Card>
            </div>
          </div>

          <div className="sponsoring-overview-lower">
            {figures.rates.contactedCount ? (
              <Card className="sponsoring-overview-wide" title="Kennzahlen" description={`Von ${figures.rates.contactedCount} angeschriebenen Firmen`}>
                <Metrics className="sponsoring-overview-rates">
                  <Metric label="Antwortquote" value={`${figures.rates.answerRatePercent} %`} detail={`${figures.rates.repliedCount} Antworten`} />
                  <Metric label="Erfolgsquote" value={`${figures.rates.successRatePercent} %`} detail={`${figures.rates.successfulCount} Zusagen`} />
                  <Metric label="Durchschnitt je Zusage" value={figures.rates.averagePledgeMinor === null ? "–" : formatEuro(figures.rates.averagePledgeMinor)} />
                </Metrics>
              </Card>
            ) : null}
            <Card title="Zusagen pro Monat" description="Gezählt nach dem Monat, in dem die Firma zuletzt geändert wurde">
              <Bars label="Zugesagte Beträge pro Monat" items={monthlyBars} />
            </Card>
            <Card title="Stand der Firmen" description={`${figures.total} ${figures.total === 1 ? "Firma" : "Firmen"}`}>
              <Bars label="Firmen nach Stand" items={pipeline} />
              <StatusLegend />
            </Card>
            {figures.largest.length ? (
              <Card title="Größte Zusagen" flush clip>
                <List>
                  {figures.largest.map((item) => (
                    <Row
                      key={item.id}
                      className="sponsor-overview-company-row"
                      title={item.name}
                      trailing={<><span className="ui-amount">{euroOrDash(item.pledgedMinor)}</span><StatusBadge status={item.status} /></>}
                      onClick={() => openDetail(item.id)}
                    />
                  ))}
                </List>
              </Card>
            ) : null}
            {figures.active.length ? (
              <Card title="Aktivste Mitglieder" description="Kontakte in den letzten 30 Tagen">
                <Bars label="Kontakte nach Mitglied in den letzten 30 Tagen" items={figures.active.map((member) => ({ name: member.name, share: member.share, value: String(member.count) }))} />
              </Card>
            ) : null}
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

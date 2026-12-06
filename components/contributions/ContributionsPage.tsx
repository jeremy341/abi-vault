"use client";

import { useMemo, useState } from "react";
import { Archive, BellRing, CalendarPlus, Download, Plus, UserRoundPlus } from "lucide-react";
import {
  Alert,
  Button,
  Card,
  EmptyState,
  Field,
  Hero,
  List,
  Meter,
  Page,
  Row,
  Select,
  SkeletonRows,
  Tabs,
} from "@/components/kit";
import { useAccess } from "@/components/auth/AccessProvider";
import type { ContributionDue, ContributionPayment } from "@/features/contributions/actions/contributions";
import { buildContributionCsv } from "@/features/contributions/export/csv";
import { filterDues, peopleWithOpenDues, summarizeDues, type DueFilter, type PersonBalance } from "@/features/contributions/overview";
import { planDueEvents } from "@/features/contributions/calendar";
import type { CalendarEvent } from "@/features/contributions/ics";
import { classReminder, openList, personReminder } from "@/features/contributions/reminders";
import { personStatement } from "@/features/contributions/statement";
import { berlinTodayIso, contributionViewMode } from "@/features/contributions/status";
import { downloadCsv } from "@/features/reports/download";
import { CalendarExportDialog } from "./CalendarExportDialog";
import { ContributionDialogs, type ContributionDialogRequest } from "./ContributionDialogs";
import { ShareTextDialog, type ShareVariant } from "./ShareTextDialog";
import { StudentContributions } from "./StudentContributions";
import {
  contributionDate,
  contributionEuro,
  ContributionStatusBadge,
  useContributionsData,
} from "./shared";

const ALL_PLANS = "all-plans";

type Reminder = { title: string; description?: string; variants: ShareVariant[] };

function csvFileName(title: string) {
  const label = title.toLocaleLowerCase("de-DE").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return `beitraege-${label || "plan"}.csv`;
}

const people = (count: number) => `${count} ${count === 1 ? "Person" : "Personen"}`;

function personReminderOf(dues: ReadonlyArray<ContributionDue>): Reminder {
  return {
    title: "Zahlungserinnerung",
    description: `Für ${dues[0]?.personName ?? "diese Person"}`,
    variants: [{ value: "person", label: "Persönlich", text: personReminder(dues, berlinTodayIso()) }],
  };
}

function groupReminderOf(dues: ReadonlyArray<ContributionDue>): Reminder {
  const today = berlinTodayIso();
  return {
    title: "Erinnerung an alle offenen",
    description: `${people(peopleWithOpenDues(dues).length)} noch offen`,
    variants: [
      { value: "class", label: "Ohne Namen", text: classReminder(dues, today), note: "Für den Klassenchat: ohne Namen und ohne persönliche Beträge." },
      { value: "team", label: "Mit Namen", text: openList(dues, today), note: "Nur für das Finanzteam. Namen und offene Beträge gehören nicht in den Klassenchat." },
    ],
  };
}

/** The text a person (or their parents) can read: every contribution of one person with its payments. */
function statementOf(dues: ReadonlyArray<ContributionDue>, payments: ReadonlyArray<ContributionPayment>): Reminder {
  return {
    title: "Beitragsübersicht",
    description: `Für ${dues[0]?.personName ?? "diese Person"}: alles, was bezahlt und was noch offen ist`,
    variants: [{
      value: "statement",
      label: "Übersicht",
      text: personStatement({ dues, payments, today: berlinTodayIso() }),
      note: "Ohne interne Notizen und ohne Gründe für Erlasse. Du kannst den Text vorher ändern.",
    }],
  };
}

type CalendarRequest = { events: CalendarEvent[] };

export default function ContributionsPage() {
  const { can } = useAccess();
  const { data, error, loading, reload } = useContributionsData();
  const [requestedPlanId, setRequestedPlanId] = useState("");
  const [filter, setFilter] = useState<DueFilter>("open");
  const [search, setSearch] = useState("");
  const [dialog, setDialog] = useState<ContributionDialogRequest | null>(null);
  const [reminder, setReminder] = useState<Reminder | null>(null);
  const [calendar, setCalendar] = useState<CalendarRequest | null>(null);
  const [notice, setNotice] = useState("");
  const canManage = can("manageContributions");
  const mode = contributionViewMode(canManage);

  const plans = useMemo(() => data?.plans ?? [], [data]);
  /* Dues of archived plans stay in the history but not on this page. */
  const activeDues = useMemo(() => {
    const ids = new Set(plans.map((plan) => plan.id));
    return (data?.dues ?? []).filter((due) => ids.has(due.planId));
  }, [data, plans]);
  const allPlans = requestedPlanId === ALL_PLANS && plans.length > 1;
  const plan = allPlans
    ? null
    : plans.find((item) => item.id === requestedPlanId)
      ?? plans.find((item) => activeDues.some((due) => due.planId === item.id && due.openAmountMinor > 0))
      ?? plans[0]
      ?? null;
  const scopeDues = useMemo(() => (plan ? activeDues.filter((due) => due.planId === plan.id) : activeDues), [activeDues, plan]);
  const summary = useMemo(() => summarizeDues(scopeDues), [scopeDues]);
  const visibleDues = useMemo(() => filterDues(scopeDues, filter, search), [scopeDues, filter, search]);
  const balances = useMemo(() => peopleWithOpenDues(activeDues, search), [activeDues, search]);
  const openPeople = useMemo(() => peopleWithOpenDues(scopeDues).length, [scopeDues]);

  function paymentsOf(dueId: string) {
    return (data?.payments ?? []).filter((payment) => payment.dueId === dueId);
  }

  function openDetails(due: ContributionDue) {
    setDialog({ kind: "details", due, payments: paymentsOf(due.dueId) });
  }

  function choosePlan(id: string) {
    setRequestedPlanId(id);
    setFilter("open");
    setSearch("");
    setNotice("");
  }

  function saved(createdPlanId?: string) {
    setDialog(null);
    setNotice("Änderung gespeichert.");
    /* Stay on this plan, also when the last open amount was just paid. */
    setRequestedPlanId(createdPlanId ?? (allPlans ? ALL_PLANS : plan?.id ?? ""));
    if (createdPlanId) {
      setFilter("open");
      setSearch("");
    }
    reload();
  }

  /* All dues and payments of one person, over every plan, also what is paid already. */
  function statementFor(clerkUserId: string) {
    const own = activeDues.filter((due) => due.clerkUserId === clerkUserId);
    const ids = new Set(own.map((due) => due.dueId));
    setDialog(null);
    setReminder(statementOf(own, (data?.payments ?? []).filter((payment) => ids.has(payment.dueId))));
  }

  function openCalendar() {
    const events = planDueEvents(plan ? [plan] : plans, scopeDues, berlinTodayIso());
    setCalendar({ events });
  }

  function exportCurrentView() {
    if (!plan) return;
    const ids = new Set(visibleDues.map((due) => due.dueId));
    downloadCsv(csvFileName(plan.title), buildContributionCsv(visibleDues, (data?.payments ?? []).filter((payment) => ids.has(payment.dueId))));
  }

  if (!can("viewContributions")) {
    return (
      <Page title="Beiträge">
        <Alert tone="danger">Du hast keinen Zugriff auf die Beitragsübersicht.</Alert>
      </Page>
    );
  }

  const planOptions = [
    ...plans.map((item) => {
      const open = summarizeDues(activeDues.filter((due) => due.planId === item.id)).openMinor;
      return { value: item.id, label: `${item.title} · ${open ? `${contributionEuro(open)} offen` : "nichts offen"}` };
    }),
    ...(plans.length > 1 ? [{ value: ALL_PLANS, label: "Alle Pläne, nach Person" }] : []),
  ];

  return (
    <Page
      className="contributions-page"
      title="Beiträge"
      description={mode === "student"
        ? "Hier siehst du, was du für die Klasse zahlen sollst, was du schon bezahlt hast und bis wann der Rest fällig ist."
        : "Hier siehst du, wer wie viel zahlen muss und wer schon bezahlt hat. Zahlungen hakst du ab, Erinnerungen kopierst du fertig."}
      aria-busy={loading}
      actions={canManage ? <Button variant="primary" onClick={() => setDialog({ kind: "new-plan" })}><Plus aria-hidden="true" /> Beitragsplan anlegen</Button> : undefined}
    >
      {error ? (
        <Alert tone="danger" action={<Button size="sm" onClick={reload}>Erneut laden</Button>}>
          {error}
        </Alert>
      ) : null}
      {notice ? <Alert tone="success" action={<Button size="sm" variant="ghost" onClick={() => setNotice("")}>Schließen</Button>}>{notice}</Alert> : null}

      {loading && !data ? (
        <Card flush><SkeletonRows rows={5} label="Beiträge werden geladen …" /></Card>
      ) : !data ? (
        <Card><EmptyState title="Beiträge nicht verfügbar" description="Die Beitragsdaten konnten nicht geladen werden." action={<Button onClick={reload}>Erneut laden</Button>} /></Card>
      ) : mode === "student" ? (
        <StudentContributions dues={activeDues} payments={data.payments} />
      ) : plans.length === 0 ? (
        <Card>
          <EmptyState
            title="Noch kein Beitragsplan"
            description="Lege fest, wie viel jede Person bis wann zahlt. Danach hakst du Zahlungen ab, siehst, wer noch offen ist, und kopierst fertige Erinnerungen."
            action={<Button variant="primary" onClick={() => setDialog({ kind: "new-plan" })}>Beitragsplan anlegen</Button>}
          />
        </Card>
      ) : (
        <>
          {plans.length > 1 ? (
            <Field label="Beitragsplan" className="contribution-plan-picker">
              <Select aria-label="Beitragsplan" value={allPlans ? ALL_PLANS : plan?.id ?? ""} onChange={choosePlan} options={planOptions} />
            </Field>
          ) : null}

          {scopeDues.length ? (
            <Hero
              label={plan ? `Noch offen · ${plan.title}` : "Noch offen in allen Plänen"}
              value={contributionEuro(summary.openMinor)}
              facts={[
                {
                  label: "Bezahlt",
                  value: contributionEuro(summary.paidMinor),
                  detail: `von ${contributionEuro(summary.expectedMinor)} erwartet`,
                  tone: "success",
                },
                {
                  label: "Überfällig",
                  value: contributionEuro(summary.overdueMinor),
                  detail: summary.overdueCount ? `${summary.overdueCount} ${summary.overdueCount === 1 ? "Beitrag" : "Beiträge"} nach Fälligkeit` : "Nichts nach Fälligkeit",
                  tone: summary.overdueCount ? "danger" : undefined,
                },
              ]}
            >
              <Meter value={summary.percent} label={`${summary.percent} Prozent sind nicht mehr offen`} />
            </Hero>
          ) : null}

          <div className="ui-toolbar contribution-toolbar">
            {plan ? (
              <Tabs
                label="Beiträge filtern"
                value={filter}
                onChange={setFilter}
                items={[
                  { value: "open", label: "Offen", count: summary.openCount },
                  { value: "done", label: "Erledigt", count: scopeDues.length - summary.openCount },
                  { value: "all", label: "Alle", count: scopeDues.length },
                ]}
              />
            ) : null}
            <input className="ui-input contribution-search" aria-label="Person suchen" placeholder="Person suchen" value={search} onChange={(event) => setSearch(event.target.value)} autoComplete="off" />
          </div>

          <Card
            title={plan ? plan.title : "Wer noch offen ist"}
            count={plan ? visibleDues.length : balances.length}
            description={plan ? `${contributionEuro(plan.amountMinor)} pro Person · fällig am ${contributionDate(plan.dueOn)}` : undefined}
            actions={(
              <>
                <Button size="sm" variant="secondary" onClick={openCalendar}>
                  <CalendarPlus aria-hidden="true" /> In den Kalender
                </Button>
                {openPeople ? (
                  <Button size="sm" variant="secondary" onClick={() => setReminder(groupReminderOf(scopeDues))}>
                    <BellRing aria-hidden="true" /> Alle erinnern
                  </Button>
                ) : null}
              </>
            )}
            footer={plan ? (
              <>
                <span className="ui-card-foot-hint">Erfasste Zahlungen buchen kein Geld in Finanzen.</span>
                <Button size="sm" onClick={() => setDialog({ kind: "add-due", plan, assignedUserIds: scopeDues.map((due) => due.clerkUserId) })}><UserRoundPlus aria-hidden="true" /> Person hinzufügen</Button>
                <Button size="sm" onClick={exportCurrentView} disabled={!visibleDues.length}><Download aria-hidden="true" /> Ansicht als CSV</Button>
                <Button size="sm" variant="ghost" onClick={() => setDialog({ kind: "archive-plan", plan })}><Archive aria-hidden="true" /> Plan archivieren</Button>
              </>
            ) : undefined}
            flush
          >
            {plan ? (
              scopeDues.length === 0 ? (
                <EmptyState size="sm" title="Noch keine Personen zugeordnet" description="Füge einzelne Personen hinzu. Beim nächsten Plan kannst du alle aktiven Mitglieder auf einmal anlegen." action={<Button size="sm" onClick={() => setDialog({ kind: "add-due", plan, assignedUserIds: [] })}>Person hinzufügen</Button>} />
              ) : visibleDues.length === 0 ? (
                search ? (
                  <EmptyState size="sm" title="Niemand mit diesem Namen" action={<Button size="sm" onClick={() => setSearch("")}>Suche leeren</Button>} />
                ) : filter === "open" ? (
                  <EmptyState size="sm" title="Niemand ist offen" description="Alle Beiträge dieses Plans sind bezahlt oder erlassen." action={<Button size="sm" onClick={() => setFilter("done")}>Erledigte anzeigen</Button>} />
                ) : (
                  <EmptyState size="sm" title="Noch nichts erledigt" description="Bezahlte und erlassene Beiträge erscheinen hier." action={<Button size="sm" onClick={() => setFilter("open")}>Offene anzeigen</Button>} />
                )
              ) : (
                <List>
                  {visibleDues.map((due) => (
                    <Row
                      key={due.dueId}
                      className="contribution-row"
                      title={due.personName}
                      subtitle={<DueLine due={due} />}
                      onClick={() => openDetails(due)}
                      actions={due.openAmountMinor > 0 ? (
                        <>
                          <Button size="sm" variant="ghost" iconOnly onClick={() => setReminder(personReminderOf([due]))} aria-label={`Erinnerung für ${due.personName}`}><BellRing aria-hidden="true" /></Button>
                          <Button size="sm" onClick={() => setDialog({ kind: "record-payment", due })} aria-label={`Zahlung von ${due.personName} erfassen`}>Zahlung</Button>
                        </>
                      ) : undefined}
                    />
                  ))}
                </List>
              )
            ) : balances.length === 0 ? (
              <EmptyState size="sm" title={search ? "Niemand mit diesem Namen" : "Niemand ist offen"} description={search ? undefined : "Alle Beiträge sind bezahlt oder erlassen."} />
            ) : (
              <List>
                {balances.map((person) => (
                  <PersonRow
                    key={person.clerkUserId}
                    person={person}
                    onOpen={() => setDialog({ kind: "person", person })}
                    onRemind={() => setReminder(personReminderOf(person.dues))}
                  />
                ))}
              </List>
            )}
          </Card>
        </>
      )}

      <ContributionDialogs
        request={dialog}
        onClose={() => { if (dialog?.kind === "booking") reload(); setDialog(null); }}
        onSaved={saved}
        onRequest={setDialog}
        onOpenDue={openDetails}
        onRemind={(dues) => { setDialog(null); setReminder(personReminderOf(dues)); }}
        onStatement={statementFor}
      />
      {calendar ? (
        <CalendarExportDialog
          title="Fälligkeiten in den Kalender"
          description="Diese Termine liegen noch vor euch. Namen von Personen kommen nicht in die Datei."
          events={calendar.events}
          fileName="beitraege.ics"
          calendarName="Abi Vault: Beiträge"
          onClose={() => setCalendar(null)}
        />
      ) : null}
      {reminder ? <ShareTextDialog {...reminder} onClose={() => setReminder(null)} /> : null}
    </Page>
  );
}

/** What is open comes first, so it survives when a narrow row cuts the line short. */
function DueLine({ due }: { due: ContributionDue }) {
  return (
    <span className="contribution-due-line">
      {due.openAmountMinor > 0 ? <b>{contributionEuro(due.openAmountMinor)} offen</b> : due.status === "bezahlt" ? <span>{contributionEuro(due.paidAmountMinor)}</span> : null}
      <ContributionStatusBadge status={due.status} />
      {due.openAmountMinor > 0 && due.paidAmountMinor > 0 ? <span>{contributionEuro(due.paidAmountMinor)} bezahlt</span> : null}
    </span>
  );
}

function PersonRow({ person, onOpen, onRemind }: { person: PersonBalance; onOpen: () => void; onRemind: () => void }) {
  return (
    <Row
      className="contribution-row"
      title={person.personName}
      subtitle={(
        <span className="contribution-due-line">
          <b>{contributionEuro(person.openMinor)} offen</b>
          {person.overdueMinor ? <ContributionStatusBadge status="überfällig" /> : null}
          <span>{person.dues.map((due) => due.planTitle).join(", ")}</span>
        </span>
      )}
      onClick={onOpen}
      actions={<Button size="sm" variant="ghost" iconOnly onClick={onRemind} aria-label={`Erinnerung für ${person.personName}`}><BellRing aria-hidden="true" /></Button>}
    />
  );
}

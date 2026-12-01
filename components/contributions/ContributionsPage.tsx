"use client";

import { useMemo, useState } from "react";
import { Archive, ClipboardCopy, Download, Plus, UserRoundPlus } from "lucide-react";
import {
  Alert,
  Button,
  Card,
  EmptyState,
  Field,
  Hero,
  Page,
  Select,
  SkeletonRows,
} from "@/components/kit";
import { useAccess } from "@/components/auth/AccessProvider";
import type { ContributionDue } from "@/features/contributions/actions/contributions";
import { buildContributionCsv } from "@/features/contributions/export/csv";
import type { ContributionStatus } from "@/features/contributions/status";
import { contributionViewMode } from "@/features/contributions/status";
import { ContributionDialogs, type ContributionDialogRequest } from "./ContributionDialogs";
import { StudentContributions } from "./StudentContributions";
import {
  contributionDate,
  contributionEuro,
  ContributionStatusBadge,
  useContributionsData,
} from "./shared";

type StatusFilter = "all" | ContributionStatus;

const STATUS_FILTERS: ReadonlyArray<{ value: StatusFilter; label: string }> = [
  { value: "all", label: "Alle Status" },
  { value: "offen", label: "Offen" },
  { value: "teilweise", label: "Teilweise bezahlt" },
  { value: "bezahlt", label: "Bezahlt" },
  { value: "überfällig", label: "Überfällig" },
  { value: "erlassen", label: "Erlassen" },
];

function currentPlanMetrics(dues: ReadonlyArray<ContributionDue>) {
  const expectedMinor = dues.reduce((sum, due) => sum + due.dueAmountMinor, 0);
  const paidMinor = dues.reduce((sum, due) => sum + due.paidAmountMinor, 0);
  const openDues = dues.filter((due) => due.openAmountMinor > 0);
  const overdueDues = dues.filter((due) => due.status === "überfällig");
  return {
    expectedMinor,
    paidMinor,
    openMinor: dues.reduce((sum, due) => sum + due.openAmountMinor, 0),
    overdueMinor: overdueDues.reduce((sum, due) => sum + due.openAmountMinor, 0),
    expectedCount: dues.filter((due) => due.status !== "erlassen").length,
    paidCount: dues.filter((due) => due.status === "bezahlt").length,
    openCount: openDues.length,
    overdueCount: overdueDues.length,
  };
}

function csvFileName(title: string) {
  const label = title.toLocaleLowerCase("de-DE").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return `beitraege-${label || "plan"}.csv`;
}

export default function ContributionsPage() {
  const { can } = useAccess();
  const { data, error, loading, reload } = useContributionsData();
  const [requestedPlanId, setRequestedPlanId] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [search, setSearch] = useState("");
  const [dialog, setDialog] = useState<ContributionDialogRequest | null>(null);
  const [notice, setNotice] = useState("");
  const canManage = can("manageContributions");
  const mode = contributionViewMode(canManage);
  const plan = data?.plans.find((item) => item.id === requestedPlanId) ?? data?.plans[0] ?? null;
  const planDues = useMemo(
    () => data && plan ? data.dues.filter((due) => due.planId === plan.id) : [],
    [data, plan],
  );
  const planMetrics = useMemo(() => currentPlanMetrics(planDues), [planDues]);
  const visibleDues = useMemo(() => {
    const term = search.trim().toLocaleLowerCase("de-DE");
    return planDues.filter((due) =>
      (statusFilter === "all" || due.status === statusFilter)
      && (!term || due.personName.toLocaleLowerCase("de-DE").includes(term)),
    );
  }, [planDues, search, statusFilter]);
  const visiblePayments = useMemo(() => {
    const ids = new Set(visibleDues.map((due) => due.dueId));
    return (data?.payments ?? []).filter((payment) => ids.has(payment.dueId));
  }, [data?.payments, visibleDues]);

  function saved(createdPlanId?: string) {
    setDialog(null);
    setNotice("Änderung gespeichert.");
    if (createdPlanId) {
      setRequestedPlanId(createdPlanId);
      setStatusFilter("all");
      setSearch("");
    }
    reload();
  }

  function duePayments(dueId: string) {
    return (data?.payments ?? []).filter((payment) => payment.dueId === dueId);
  }

  function openPaymentHistory(due: ContributionDue) {
    setDialog({ kind: "payments", due, payments: duePayments(due.dueId) });
  }

  async function copyOverdueNames() {
    const names = visibleDues.map((due) => due.personName).join("\n");
    if (!names) {
      setNotice("In dieser Ansicht gibt es keine überfälligen Beiträge.");
      return;
    }
    try {
      await navigator.clipboard.writeText(names);
      setNotice("Namen kopiert. Es wurde keine Nachricht versendet.");
    } catch {
      setNotice("Die Namen konnten nicht kopiert werden. Bitte prüfe die Browserberechtigung.");
    }
  }

  function exportCurrentView() {
    if (!plan) return;
    const csv = buildContributionCsv(visibleDues, visiblePayments);
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = csvFileName(plan.title);
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  if (!can("viewContributions")) {
    return (
      <Page title="Beiträge" eyebrow="Finanzen">
        <Alert tone="danger">Du hast keinen Zugriff auf die Beitragsübersicht.</Alert>
      </Page>
    );
  }

  return (
    <Page
      className="contributions-page"
      title="Beiträge"
      eyebrow="Finanzen"
      description={mode === "committee" ? "Beitragspläne und erfasste Zahlungen der Klasse." : undefined}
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
        <Card><EmptyState title="Beiträge nicht verfügbar" description="Die Beitragsdaten konnten nicht geladen werden. Bitte lade die Seite erneut." action={<Button onClick={reload}>Erneut laden</Button>} /></Card>
      ) : mode === "student" ? (
        <StudentContributions dues={data.dues} payments={data.payments} />
      ) : data.plans.length === 0 ? (
        <Card>
          <EmptyState title="Noch kein Beitragsplan" description="Wenn ein Plan angelegt wurde, erscheint hier die Übersicht der eingetragenen Beiträge." />
        </Card>
      ) : plan ? (
        <>
          <Alert tone="warning">Diese Übersicht erfasst, dass jemand bezahlt hat. Das Geld wird dadurch nicht in Finanzen gebucht; das Finanzteam übernimmt diese Buchung separat.</Alert>
          <Hero
            className="contribution-hero"
            label={`Erwartet · ${planMetrics.expectedCount} Personen`}
            value={contributionEuro(planMetrics.expectedMinor)}
            facts={[
              { label: "Bezahlt", value: contributionEuro(planMetrics.paidMinor), detail: `${planMetrics.paidCount} vollständig bezahlt`, tone: "success" },
              { label: "Offen", value: contributionEuro(planMetrics.openMinor), detail: `${planMetrics.openCount} Beiträge noch offen`, tone: planMetrics.openCount ? "warning" : undefined },
              { label: "Überfällig", value: contributionEuro(planMetrics.overdueMinor), detail: `${planMetrics.overdueCount} überfällig`, tone: planMetrics.overdueCount ? "danger" : undefined },
            ]}
          />

          <div className="contribution-plan-toolbar">
            <Field label="Beitragsplan">
              <Select
                aria-label="Beitragsplan"
                value={plan.id}
                onChange={(value) => { setRequestedPlanId(value); setStatusFilter("all"); setSearch(""); setNotice(""); }}
                options={data.plans.map((item) => ({ value: item.id, label: `${item.title} · ${contributionDate(item.dueOn)}` }))}
              />
            </Field>
            <div className="contribution-plan-actions">
              <Button size="sm" variant="secondary" onClick={() => { setStatusFilter("überfällig"); setNotice("Überfällige Beiträge werden angezeigt. Es wird keine Nachricht versendet."); }}>
                Überfällige Beiträge anzeigen
              </Button>
              {statusFilter === "überfällig" ? <Button size="sm" variant="secondary" onClick={() => { void copyOverdueNames(); }}><ClipboardCopy aria-hidden="true" /> Namen kopieren</Button> : null}
              <Button size="sm" variant="secondary" onClick={exportCurrentView}><Download aria-hidden="true" /> CSV exportieren</Button>
              <Button size="sm" variant="secondary" onClick={() => setDialog({ kind: "add-due", plan, assignedUserIds: planDues.map((due) => due.clerkUserId) })}><UserRoundPlus aria-hidden="true" /> Person hinzufügen</Button>
              <Button size="sm" variant="ghost" onClick={() => setDialog({ kind: "archive-plan", plan })}><Archive aria-hidden="true" /> Plan archivieren</Button>
            </div>
          </div>

          <div className="contribution-list-toolbar ui-toolbar">
            <Field label="Person suchen" className="contribution-search-field">
              <input className="ui-input" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name eingeben" autoComplete="off" />
            </Field>
            <Field label="Status" className="contribution-filter-field">
              <Select aria-label="Status" value={statusFilter} onChange={setStatusFilter} options={STATUS_FILTERS} />
            </Field>
            {search || statusFilter !== "all" ? <Button size="sm" variant="ghost" onClick={() => { setSearch(""); setStatusFilter("all"); setNotice(""); }}>Filter zurücksetzen</Button> : null}
          </div>

          <Card title={statusFilter === "überfällig" ? "Überfällige Beiträge" : "Beitragsregister"} count={visibleDues.length} flush>
            {planDues.length === 0 ? (
              <EmptyState size="sm" title="Noch keine Personen zugeordnet" description="Füge einzelne Personen hinzu oder lege den nächsten Beitragsplan für alle aktiven Mitglieder an." action={<Button size="sm" onClick={() => setDialog({ kind: "add-due", plan, assignedUserIds: [] })}>Person hinzufügen</Button>} />
            ) : visibleDues.length === 0 ? (
              <EmptyState size="sm" title="Keine passenden Beiträge" description="Ändere die Suche oder den Statusfilter." action={<Button size="sm" onClick={() => { setSearch(""); setStatusFilter("all"); }}>Filter zurücksetzen</Button>} />
            ) : (
              <>
                <div className="contribution-table-wrap">
                  <table className="ui-table contribution-table">
                    <thead>
                      <tr>
                        <th scope="col">Person</th>
                        <th scope="col">Status</th>
                        <th scope="col" data-align="end">Bezahlt</th>
                        <th scope="col" data-align="end">Offen</th>
                        <th scope="col" data-hide="narrow">Fällig am</th>
                        <th scope="col">Zahlungen</th>
                        <th scope="col">Aktionen</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleDues.map((due) => (
                        <tr key={due.dueId}>
                          <td><b className="contribution-person-name">{due.personName}</b></td>
                          <td><ContributionStatusBadge status={due.status} /></td>
                          <td data-align="end">{contributionEuro(due.paidAmountMinor)}</td>
                          <td data-align="end">{contributionEuro(due.openAmountMinor)}</td>
                          <td data-hide="narrow" data-late={due.status === "überfällig" || undefined}>{contributionDate(due.dueOn)}</td>
                          <td><Button size="sm" variant="ghost" onClick={() => openPaymentHistory(due)}>Ansehen ({duePayments(due.dueId).length})</Button></td>
                          <td><DueActions due={due} onRecord={() => setDialog({ kind: "record-payment", due })} onWaive={() => setDialog({ kind: "waive-due", due })} onReduce={() => setDialog({ kind: "reduce-due", due })} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <ul className="contribution-mobile-list">
                  {visibleDues.map((due) => (
                    <li className="contribution-mobile-item" key={due.dueId}>
                      <div className="contribution-mobile-heading">
                        <b>{due.personName}</b>
                        <ContributionStatusBadge status={due.status} />
                      </div>
                      <dl className="contribution-mobile-facts">
                        <div><dt>Bezahlt</dt><dd>{contributionEuro(due.paidAmountMinor)}</dd></div>
                        <div><dt>Offen</dt><dd>{contributionEuro(due.openAmountMinor)}</dd></div>
                        <div><dt>Fällig am</dt><dd data-late={due.status === "überfällig" || undefined}>{contributionDate(due.dueOn)}</dd></div>
                      </dl>
                      <div className="contribution-mobile-secondary">
                        <Button size="sm" variant="ghost" onClick={() => openPaymentHistory(due)}>Zahlungen ansehen ({duePayments(due.dueId).length})</Button>
                      </div>
                      <DueActions due={due} onRecord={() => setDialog({ kind: "record-payment", due })} onWaive={() => setDialog({ kind: "waive-due", due })} onReduce={() => setDialog({ kind: "reduce-due", due })} />
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Card>
        </>
      ) : null}

      <ContributionDialogs
        request={dialog}
        onClose={() => { if (dialog?.kind === "booking") reload(); setDialog(null); }}
        onSaved={saved}
        onRequestBooking={(payment) => setDialog({ kind: "booking", payment })}
        onRequestVoid={(payment) => setDialog({ kind: "void-payment", payment })}
      />
    </Page>
  );
}

function DueActions({ due, onRecord, onWaive, onReduce }: {
  due: ContributionDue;
  onRecord: () => void;
  onWaive: () => void;
  onReduce: () => void;
}) {
  const canChange = due.status !== "bezahlt" && due.status !== "erlassen" && due.dueAmountMinor > 0;
  const canWaive = canChange && due.paidAmountMinor === 0;
  return (
    <div className="contribution-row-actions">
      {due.openAmountMinor > 0 ? <Button size="sm" variant="primary" onClick={onRecord}>Zahlung erfassen</Button> : null}
      {canChange ? <Button size="sm" variant="secondary" onClick={onReduce}>Anpassen</Button> : null}
      {canWaive ? <Button size="sm" variant="ghost" onClick={onWaive}>Erlassen</Button> : null}
    </div>
  );
}

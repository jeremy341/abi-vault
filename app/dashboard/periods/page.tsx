"use client";

import { ListChecks, LockOpen } from "lucide-react";
import { useEffect, useState } from "react";
import { Alert, Button, Card, EmptyState, List, Page, Section, SkeletonRows, Tabs } from "@/components/kit";
import { LoadingStatus } from "@/components/ui/loading-state";
import { PeriodClosePanel } from "@/components/finance/periods/PeriodClosePanel";
import { openPoints, periodState } from "@/components/finance/periods/period-state";
import { getPeriodCloseCheck } from "@/features/finance/actions/period-close";
import {
  listAccountingPeriodsForCurrentOrganization,
  type AccountingPeriodListItem,
} from "@/features/finance/actions/queries";
import type { PeriodCloseCheck } from "@/features/finance/schemas/period-close";

type View = "due" | "all" | "locked";

const monthName = new Intl.DateTimeFormat("de-DE", { month: "long", year: "numeric" });

export default function PeriodsPage() {
  const [periods, setPeriods] = useState<AccountingPeriodListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [retryKey, setRetryKey] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [chosenView, setView] = useState<View | null>(null);
  const [checks, setChecks] = useState<ReadonlyMap<string, PeriodCloseCheck>>(new Map());
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState("");

  useEffect(() => {
    let active = true;
    listAccountingPeriodsForCurrentOrganization()
      .then((result) => {
        if (!active) return;
        if (!result.ok) {
          setError("Die Monate konnten nicht geladen werden. Versuche es noch einmal.");
          return;
        }
        setPeriods(result.items);
      })
      .catch(() => {
        if (active) setError("Die Monate konnten nicht geladen werden. Versuche es noch einmal.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [retryKey]);

  function retryLoad() {
    setLoading(true);
    setError("");
    setRetryKey((current) => current + 1);
  }

  function onPeriodChanged(periodId: string, status: AccountingPeriodListItem["status"], reason: string) {
    /* Stay on the open view, even when the last due month has just been closed. */
    setView(view);
    setChecks((current) => new Map([...current].filter(([id]) => id !== periodId)));
    setPeriods((current) => current.map((period) => period.id === periodId
      ? {
          ...period,
          status,
          lockedAt: status === "locked" ? new Date().toISOString() : null,
          lockedByName: status === "locked" ? "Dir" : null,
          lockReason: reason,
        }
      : period));
  }

  /* Closing starts with the oldest month, so the due list runs forwards in time. */
  const due = periods.filter((period) => periodState(period) === "due").sort((a, b) => a.year - b.year || a.month - b.month);
  const locked = periods.filter((period) => period.status === "locked");
  const view: View = chosenView ?? (due.length ? "due" : "all");
  const listed = view === "due" ? due : view === "locked" ? locked : periods;

  async function checkAllDue() {
    if (checking) return;
    setChecking(true);
    setCheckError("");
    setView("due");
    const found = new Map<string, PeriodCloseCheck>();
    let failures = 0;
    for (const period of due) {
      try {
        const result = await getPeriodCloseCheck(period.id);
        if (result.success) found.set(period.id, result.data);
        else failures += 1;
      } catch {
        failures += 1;
      }
      setChecks(new Map(found));
    }
    if (failures) setCheckError(`${failures} von ${due.length} Monaten konnten nicht geprüft werden. Versuche es noch einmal.`);
    setChecking(false);
  }

  const checked = due.filter((period) => checks.has(period.id));
  const ready = checked.filter((period) => !openPoints(checks.get(period.id)!)).length;

  const yearGroups = new Map<number, AccountingPeriodListItem[]>();
  for (const period of listed) {
    yearGroups.set(period.year, [...(yearGroups.get(period.year) ?? []), period]);
  }

  return (
    <Page
      title="Zeiträume"
      description="Hier schließt ihr Monat für Monat ab, wenn alles stimmt. Danach kann niemand mehr etwas in einem abgeschlossenen Monat ändern."
      width="narrow"
      aria-busy={loading}
      actions={due.length ? (
        <Button variant="primary" onClick={() => { void checkAllDue(); }} disabled={checking} aria-busy={checking}>
          <ListChecks aria-hidden="true" /> {checking ? `Prüft ${checked.length} von ${due.length}` : "Alle fälligen Monate prüfen"}
        </Button>
      ) : undefined}
    >
      <LoadingStatus loading={loading} label="Monate werden geladen…" />
      {error ? (
        <Alert
          tone="danger"
          action={<Button size="sm" variant="secondary" onClick={retryLoad}>Erneut laden</Button>}
        >
          {error}
        </Alert>
      ) : null}
      {notice ? <Alert tone="success">{notice}</Alert> : null}
      {checkError ? <Alert tone="danger">{checkError}</Alert> : null}
      {!checking && checked.length ? (
        <Alert>{ready} von {checked.length} geprüften Monaten {ready === 1 ? "ist" : "sind"} bereit zum Abschluss.</Alert>
      ) : null}

      {loading && !periods.length ? (
        <Card flush><SkeletonRows rows={6} label="Monate werden geladen" /></Card>
      ) : null}
      {!loading && !error && !periods.length ? (
        <Card><EmptyState icon={<LockOpen />} title="Noch keine Monate vorhanden" description="Sobald ihr die erste Buchung anlegt, erscheint hier der Monat." /></Card>
      ) : null}

      {due.length && view === "due" ? (
        <Card title="So schließt ihr einen Monat ab" description={`Als Nächstes dran: ${monthName.format(new Date(due[0].year, due[0].month - 1, 1))}. Fangt mit dem ältesten Monat an.`}>
          <ol className="period-guide">
            <li><b>Prüfen:</b> Öffne den Monat. Die Liste zeigt, was noch fehlt, zum Beispiel Belege oder Bankvorschläge.</li>
            <li><b>Erledigen:</b> Jede offene Zeile hat eine Taste, die dich zur richtigen Seite bringt. Komm danach hierher zurück.</li>
            <li><b>Abschließen:</b> Ist alles erledigt, tippst du auf „Monat abschließen“. Danach ist der Monat zu. Nur ein Administrator kann ihn mit Begründung wieder öffnen.</li>
          </ol>
        </Card>
      ) : null}

      {periods.length ? (
        <Tabs
          label="Monate"
          value={view}
          onChange={setView}
          items={[
            { value: "due", label: "Zum Abschließen", count: due.length },
            { value: "locked", label: "Abgeschlossen", count: locked.length },
            { value: "all", label: "Alle" },
          ]}
        />
      ) : null}

      {periods.length && !listed.length ? (
        <Card>
          <EmptyState size="sm" title={view === "due" ? "Kein Monat wartet auf den Abschluss" : "Noch kein Monat ist abgeschlossen"}
            description={view === "due" ? "Ein Monat taucht hier auf, sobald er zu Ende ist." : "Abgeschlossene Monate findest du hier."} />
        </Card>
      ) : null}

      {Array.from(yearGroups.entries()).map(([year, items]) => (
        <Section key={year} title={String(year)}>
          <Card flush clip>
            <List className="finance-period-list">
              {items.map((period) => (
                <PeriodClosePanel
                  key={period.id}
                  period={period}
                  summary={checks.get(period.id)}
                  defaultExpanded={view === "due" && period.id === due[0]?.id}
                  onPeriodChanged={onPeriodChanged}
                  onNotice={setNotice}
                />
              ))}
            </List>
          </Card>
        </Section>
      ))}
    </Page>
  );
}

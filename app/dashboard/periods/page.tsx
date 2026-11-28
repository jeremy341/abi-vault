"use client";

import { LockOpen } from "lucide-react";
import { useEffect, useState } from "react";
import { Alert, Button, Card, EmptyState, List, Page, Section, SkeletonRows } from "@/components/kit";
import { LoadingStatus } from "@/components/ui/loading-state";
import { PeriodClosePanel } from "@/components/finance/periods/PeriodClosePanel";
import {
  listAccountingPeriodsForCurrentOrganization,
  type AccountingPeriodListItem,
} from "@/features/finance/actions/queries";

export default function PeriodsPage() {
  const [periods, setPeriods] = useState<AccountingPeriodListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [retryKey, setRetryKey] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    listAccountingPeriodsForCurrentOrganization()
      .then((result) => {
        if (!active) return;
        if (!result.ok) {
          setError("Die Buchungszeiträume konnten nicht geladen werden.");
          return;
        }
        setPeriods(result.items);
      })
      .catch(() => {
        if (active) setError("Die Buchungszeiträume konnten nicht geladen werden.");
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

  const yearGroups = new Map<number, AccountingPeriodListItem[]>();
  for (const period of periods) {
    yearGroups.set(period.year, [...(yearGroups.get(period.year) ?? []), period]);
  }

  return (
    <Page
      title="Zeiträume"
      description="In gesperrten Monaten können gebuchte Transaktionen nicht mehr geändert werden. Prüfe vor dem Abschluss alle offenen Belege und Bankvorschläge."
      width="narrow"
      aria-busy={loading}
    >
      <LoadingStatus loading={loading} label="Buchungszeiträume werden geladen…" />
      {error ? (
        <Alert
          tone="danger"
          action={<Button size="sm" variant="secondary" onClick={retryLoad}>Erneut laden</Button>}
        >
          {error}
        </Alert>
      ) : null}
      {notice ? <Alert tone="success">{notice}</Alert> : null}

      {loading && !periods.length ? (
        <Card flush><SkeletonRows rows={6} label="Buchungszeiträume werden geladen" /></Card>
      ) : null}
      {!loading && !error && !periods.length ? (
        <Card><EmptyState icon={<LockOpen />} title="Keine Buchungszeiträume gefunden" /></Card>
      ) : null}

      {Array.from(yearGroups.entries()).map(([year, items]) => (
        <Section key={year} title={String(year)} count={`${items.length} Monate`}>
          <Card flush clip>
            <List className="finance-period-list">
              {items.map((period) => (
                <PeriodClosePanel
                  key={period.id}
                  period={period}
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

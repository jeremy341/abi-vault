"use client";

import { Lock, LockOpen } from "lucide-react";
import { useEffect, useState } from "react";
import { Alert, Button, Card, EmptyState, Field, List, ModalBody, ModalCancel, ModalFooter, ModalHeader, Page, Row, Section, SkeletonRows, Status, Tile } from "@/components/kit";
import { Dialog } from "@/components/ui/dialog";
import { LoadingStatus } from "@/components/ui/loading-state";
import {
  listAccountingPeriodsForCurrentOrganization,
  type AccountingPeriodListItem,
} from "@/features/finance/actions/queries";
import { lockAccountingPeriod, unlockAccountingPeriod } from "@/features/finance/actions/wallets";

const monthFormatter = new Intl.DateTimeFormat("de-DE", {
  month: "long",
  year: "numeric",
});

function periodLabel(period: AccountingPeriodListItem) {
  return monthFormatter.format(new Date(period.year, period.month - 1, 1));
}

export default function PeriodsPage() {
  const [periods, setPeriods] = useState<AccountingPeriodListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [target, setTarget] = useState<AccountingPeriodListItem | null>(null);
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);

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
        if (active) {
          setError("Die Buchungszeiträume konnten nicht geladen werden.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  function openPeriodAction(period: AccountingPeriodListItem) {
    setTarget(period);
    setReason("");
    setMessage("");
  }

  async function confirmPeriodAction() {
    if (!target || saving || !reason.trim()) return;
    setSaving(true);
    const action = target.status === "open" ? lockAccountingPeriod : unlockAccountingPeriod;
    const result = await action({ periodId: target.id, reason: reason.trim() });
    if (!result.success) {
      setMessage(result.error.message);
    } else {
      setPeriods((current) =>
        current.map((period) =>
          period.id === target.id
            ? {
                ...period,
                status: target.status === "open" ? "locked" : "open",
              }
            : period,
        ),
      );
      setTarget(null);
      setMessage(`${periodLabel(target)} wurde ${target.status === "open" ? "gesperrt" : "entsperrt"}.`);
    }
    setSaving(false);
  }

  const yearGroups = new Map<number, AccountingPeriodListItem[]>();
  for (const period of periods) {
    yearGroups.set(period.year, [...(yearGroups.get(period.year) ?? []), period]);
  }

  return (
    <Page
      title="Zeiträume"
      eyebrow="Nur für Administratoren"
      description="In gesperrten Monaten können gebuchte Transaktionen nicht mehr geändert werden."
      width="narrow"
      aria-busy={loading}
    >
      <LoadingStatus loading={loading} label="Buchungszeiträume werden geladen…" />
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {message && !target ? <Alert>{message}</Alert> : null}

      {loading && !periods.length ? (
        <Card flush><SkeletonRows rows={6} label="Buchungszeiträume werden geladen" /></Card>
      ) : null}
      {!loading && !error && !periods.length ? (
        <Card><EmptyState icon={<LockOpen />} title="Keine Buchungszeiträume gefunden" /></Card>
      ) : null}

      {Array.from(yearGroups.entries()).map(([year, items]) => (
        <Section key={year} title={String(year)} count={`${items.length} Monate`}>
          <Card flush clip>
            <List>
              {items.map((period) => {
                const open = period.status === "open";
                return (
                  <Row
                    key={period.id}
                    leading={<Tile tone={open ? undefined : "solid"}>{open ? <LockOpen /> : <Lock />}</Tile>}
                    title={periodLabel(period)}
                    subtitle={<Status tone={open ? "success" : undefined}>{open ? "Offen" : period.lockedByName ? `Gesperrt von ${period.lockedByName}` : "Gesperrt"}</Status>}
                    actions={
                      <Button size="sm" onClick={() => openPeriodAction(period)}>
                        {open ? "Sperren" : "Entsperren"}
                      </Button>
                    }
                  />
                );
              })}
            </List>
          </Card>
        </Section>
      ))}

      {target ? (
        <Dialog
          label={target.status === "open" ? "Buchungszeitraum sperren" : "Buchungszeitraum entsperren"}
          size="sm"
          onClose={() => { if (!saving) setTarget(null); }}
        >
          <ModalHeader
            title={target.status === "open" ? `${periodLabel(target)} sperren?` : `${periodLabel(target)} entsperren?`}
            description={
              target.status === "open"
                ? "Gebuchte Transaktionen können nach dem Sperren nicht mehr geändert werden."
                : "Der Zeitraum wird wieder für berechtigte Änderungen geöffnet."
            }
            closeDisabled={saving}
          />
          <ModalBody className="ui-form">
            <Field label="Grund">
              <textarea className="ui-input" rows={3} placeholder="z. B. Monatsabschluss geprüft" value={reason} onChange={(event) => setReason(event.target.value)} />
            </Field>
            {message ? <Alert tone="danger">{message}</Alert> : null}
          </ModalBody>
          <ModalFooter>
            <ModalCancel disabled={saving} />
            <Button variant="primary" onClick={confirmPeriodAction} disabled={saving || !reason.trim()} aria-busy={saving}>
              {saving ? "Wird gespeichert …" : target.status === "open" ? "Zeitraum sperren" : "Zeitraum entsperren"}
            </Button>
          </ModalFooter>
        </Dialog>
      ) : null}
    </Page>
  );
}

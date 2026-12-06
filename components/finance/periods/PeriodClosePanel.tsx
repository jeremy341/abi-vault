"use client";

import { useCallback, useEffect, useId, useState } from "react";
import { AlertTriangle, ChevronDown, CircleCheck, RefreshCw } from "lucide-react";
import { Alert, Badge, Button, Field, List, ModalBody, ModalCancel, ModalFooter, ModalHeader, Row, Section, Status } from "@/components/kit";
import { Dialog } from "@/components/ui/dialog";
import { useAccess } from "@/components/auth/AccessProvider";
import type { AccountingPeriodListItem } from "@/features/finance/actions/queries";
import { getPeriodCloseCheck, lockPeriodChecked, unlockPeriodChecked } from "@/features/finance/actions/period-close";
import type { PeriodCloseCheck } from "@/features/finance/schemas/period-close";
import { PERIOD_STATE_LABEL, openPoints, periodState } from "./period-state";

const monthFormatter = new Intl.DateTimeFormat("de-DE", {
  month: "long",
  year: "numeric",
});

function periodLabel(period: AccountingPeriodListItem) {
  return monthFormatter.format(new Date(period.year, period.month - 1, 1));
}

function PeriodCloseItems({ check }: { check: PeriodCloseCheck }) {
  const items = [
    {
      label: "Ausstehende Belege",
      count: check.pendingReceipts.count,
      href: "/dashboard/receipts",
      linkLabel: "Belege prüfen",
    },
    {
      label: "Fehlende Belege",
      count: check.missingReceipts.count,
      href: "/dashboard/transactions?filter=receipt-missing",
      linkLabel: "Fehlende Belege ergänzen",
    },
    {
      label: "Bankvorschläge zur Prüfung",
      count: check.pendingBankSuggestions.count,
      href: "/dashboard/transactions",
      linkLabel: "Buchungen ansehen",
    },
  ];

  return (
    <List className="finance-period-blockers">
      {items.map((item) => (
        <Row
          key={item.label}
          href={item.href}
          title={item.label}
          subtitle={item.linkLabel}
          trailing={<Badge tone={item.count > 0 ? "warning" : "neutral"}>{item.count}</Badge>}
        />
      ))}
    </List>
  );
}

function PeriodCloseSummary({ check, period }: { check: PeriodCloseCheck; period: AccountingPeriodListItem }) {
  return (
    <>
      {!check.monthEnded ? (
        <Alert>
          Abschluss ab dem <time dateTime={check.closesAt}>{new Intl.DateTimeFormat("de-DE", { dateStyle: "long", timeZone: "UTC" })
            .format(Date.UTC(period.year, period.month, 1))}</time> möglich. Bis dahin kannst du die Belege und Bankvorschläge prüfen.
        </Alert>
      ) : check.canLock ? (
        <Alert tone="success" icon={<CircleCheck aria-hidden="true" />}>
          <strong>Bereit zum Abschluss.</strong> Für diesen Zeitraum gibt es keine offenen Punkte.
        </Alert>
      ) : (
        <Alert tone="warning" icon={<AlertTriangle aria-hidden="true" />}>
          Der Abschluss wartet auf die Prüfung der offenen Punkte.
        </Alert>
      )}
      <PeriodCloseItems check={check} />
    </>
  );
}

export function PeriodClosePanel({
  period,
  summary,
  onPeriodChanged,
  onNotice,
}: {
  period: AccountingPeriodListItem;
  /** The result of "check all due months", shown without opening the month. */
  summary?: PeriodCloseCheck;
  onPeriodChanged: (periodId: string, status: AccountingPeriodListItem["status"], reason: string) => void;
  onNotice: (notice: string) => void;
}) {
  const { can } = useAccess();
  const [expanded, setExpanded] = useState(false);
  const contentId = useId();
  const [check, setCheck] = useState<PeriodCloseCheck | null>(null);
  const [checkLoading, setCheckLoading] = useState(period.status === "open");
  const [checkError, setCheckError] = useState("");
  const [dialog, setDialog] = useState<"lock" | "unlock" | null>(null);
  const [forceMode, setForceMode] = useState(false);
  const [reason, setReason] = useState("");
  const [actionError, setActionError] = useState("");
  const [saving, setSaving] = useState(false);
  const label = periodLabel(period);
  const canForce = can("lockPeriods");
  const canUnlock = can("unlockPeriods");
  const state = periodState(period);
  const points = summary && state === "due" ? openPoints(summary) : null;

  const applyCheckResult = useCallback((result: Awaited<ReturnType<typeof getPeriodCloseCheck>>) => {
    if (result.success) {
      setCheck(result.data);
      setCheckError("");
    } else {
      setCheck(null);
      setCheckError(result.error.message);
    }
    setCheckLoading(false);
  }, []);

  const [checkVersion, setCheckVersion] = useState(0);
  function refreshCheck() {
    setCheckLoading(true);
    setCheckError("");
    setCheckVersion((version) => version + 1);
  }

  useEffect(() => {
    if (!expanded || period.status !== "open") return;
    let active = true;
    getPeriodCloseCheck(period.id).then((result) => {
      if (active) applyCheckResult(result);
    }).catch(() => {
      if (!active) return;
      setCheck(null);
      setCheckError("Der Abschluss-Check konnte nicht geladen werden.");
      setCheckLoading(false);
    });
    return () => { active = false; };
  }, [applyCheckResult, expanded, period.id, period.status, checkVersion]);

  function openDialog(mode: "lock" | "unlock") {
    setDialog(mode);
    setForceMode(false);
    setReason("");
    setActionError("");
    if (mode === "lock") {
      refreshCheck();
    }
  }

  function closeDialog() {
    if (saving) return;
    setDialog(null);
    setForceMode(false);
  }

  async function confirmLock(force: boolean) {
    if (!check?.monthEnded || checkLoading || saving) return;
    if (!force && !check.canLock) return;
    if (!canForce || (force && reason.trim().length < 10) || (!force && !reason.trim())) return;

    setSaving(true);
    setActionError("");
    const result = await lockPeriodChecked({ periodId: period.id, reason, force });
    if (result.success) {
      setDialog(null);
      onPeriodChanged(period.id, "locked", reason.trim());
      onNotice(force
        ? `${label} wurde trotz offener Punkte abgeschlossen.`
        : `${label} wurde abgeschlossen.`);
    } else {
      setActionError(result.error.message);
      if (result.error.code === "PERIOD_HAS_OPEN_ITEMS" || result.error.code === "PERIOD_NOT_ENDED") {
        setForceMode(false);
        refreshCheck();
      }
    }
    setSaving(false);
  }

  async function confirmUnlock() {
    if (saving || !canUnlock || reason.trim().length < 10) return;
    setSaving(true);
    setActionError("");
    const result = await unlockPeriodChecked({ periodId: period.id, reason });
    if (result.success) {
      setDialog(null);
      setCheck(null);
      setCheckError("");
      setCheckLoading(true);
      onPeriodChanged(period.id, "open", reason.trim());
      onNotice(`${label} wurde wieder geöffnet.`);
    } else {
      setActionError(result.error.message);
    }
    setSaving(false);
  }

  return (
    <div className="finance-period-item">
      <Row
        className="ui-row-wrap"
        title={label}
        subtitle={points === null ? undefined : points || "Keine offenen Punkte"}
        trailing={<>
          {points === "" ? <Status tone="success">Bereit</Status>
            : state === "due" ? <Status tone="warning">{points ? "Offene Punkte" : PERIOD_STATE_LABEL.due}</Status>
              : <span className="ui-label-muted">{PERIOD_STATE_LABEL[state]}</span>}
          <ChevronDown className="finance-period-chevron" aria-hidden="true" size={16} />
        </>}
        aria-expanded={expanded}
        aria-controls={contentId}
        onClick={() => {
          if (!expanded && period.status === "open") setCheckLoading(true);
          setExpanded(!expanded);
        }}
      />

      <div id={contentId} hidden={!expanded}>
        {expanded && period.status === "open" ? (
          <Section title="Abschluss-Check" className="finance-period-check">
            {checkLoading ? (
              <span className="ui-inline-loading" role="status">
                <span className="ui-spinner" aria-hidden="true" /> Abschluss-Check wird geladen…
              </span>
            ) : checkError ? (
              <Alert
                tone="danger"
                action={<Button size="sm" variant="secondary" onClick={refreshCheck}><RefreshCw aria-hidden="true" /> Erneut prüfen</Button>}
              >
                {checkError}
              </Alert>
            ) : check ? (
              <>
                <PeriodCloseSummary check={check} period={period} />
                {check.monthEnded && canForce ? <div className="finance-period-check-actions">
                  <Button variant="primary" onClick={() => openDialog("lock")}>
                    {check.canLock ? "Zeitraum abschließen" : "Abschluss prüfen"}
                  </Button>
                </div> : null}
              </>
            ) : null}
          </Section>
        ) : expanded && period.status === "locked" ? (
          <Section title="Abschluss" className="finance-period-check">
            {period.lockedByName ? <p>Gesperrt von {period.lockedByName}.</p> : null}
            {period.lockReason ? <p>{period.lockReason}</p> : null}
            {canUnlock ? (
              <div className="finance-period-check-actions"><Button size="sm" onClick={() => openDialog("unlock")}>Entsperren</Button></div>
            ) : !period.lockedByName && !period.lockReason ? <p>Dieser Zeitraum ist gesperrt.</p> : null}
          </Section>
        ) : null}
      </div>

      {dialog ? (
        <Dialog
          label={dialog === "lock" ? "Buchungszeitraum abschließen" : "Buchungszeitraum entsperren"}
          size="md"
          onClose={closeDialog}
        >
          <ModalHeader
            title={dialog === "lock" ? `${label} abschließen?` : `${label} wieder öffnen?`}
            description={dialog === "lock"
              ? "Nach dem Abschluss können gebuchte Transaktionen in diesem Zeitraum nicht mehr geändert werden."
              : "Nach dem Entsperren können berechtigte Personen wieder Buchungen in diesem Zeitraum anlegen und ändern."}
            closeDisabled={saving}
          />
          <ModalBody className="ui-form finance-period-dialog-body">
            {dialog === "lock" ? (
              checkLoading ? (
                <span className="ui-inline-loading" role="status">
                  <span className="ui-spinner" aria-hidden="true" /> Abschluss-Check wird aktualisiert…
                </span>
              ) : checkError ? (
                <Alert
                  tone="danger"
                  action={<Button size="sm" variant="secondary" onClick={refreshCheck}><RefreshCw aria-hidden="true" /> Erneut prüfen</Button>}
                >
                  {checkError}
                </Alert>
              ) : check ? (
                <>
                  <PeriodCloseSummary check={check} period={period} />
                  {check.monthEnded && forceMode ? (
                    <>
                      <Alert tone="warning" icon={<AlertTriangle aria-hidden="true" />}>
                        <strong>Abschluss trotz offener Punkte.</strong> Dieser Ausnahmeabschluss und die angezeigten Zähler werden im Prüfprotokoll festgehalten.
                      </Alert>
                      <Field
                        label="Grund für den Ausnahmeabschluss"
                        hint="Mindestens zehn Zeichen. Der Grund wird im Prüfprotokoll gespeichert."
                      >
                        <textarea
                          className="ui-input"
                          rows={3}
                          required
                          minLength={10}
                          maxLength={500}
                          aria-invalid={reason.trim().length > 0 && reason.trim().length < 10}
                          placeholder="Warum wird trotz offener Punkte abgeschlossen?"
                          value={reason}
                          onChange={(event) => setReason(event.target.value)}
                        />
                      </Field>
                    </>
                  ) : check.canLock ? (
                    <Field label="Grund für den Abschluss" hint="Der Grund wird im Prüfprotokoll gespeichert.">
                      <textarea
                        className="ui-input"
                        rows={3}
                        required
                        maxLength={500}
                        placeholder="z. B. Monatsabschluss geprüft"
                        value={reason}
                        onChange={(event) => setReason(event.target.value)}
                      />
                    </Field>
                  ) : null}
                </>
              ) : null
            ) : (
              <>
                <Alert tone="warning" icon={<AlertTriangle aria-hidden="true" />}>
                  Der Zeitraum wird wieder für berechtigte Buchungen geöffnet. Bereits gespeicherte Buchungen bleiben erhalten; neue Änderungen werden wie bisher protokolliert.
                </Alert>
                <Field label="Grund für die Entsperrung" hint="Mindestens zehn Zeichen. Der Grund wird im Prüfprotokoll gespeichert.">
                  <textarea
                    className="ui-input"
                    rows={3}
                    required
                    minLength={10}
                    maxLength={500}
                    aria-invalid={reason.trim().length > 0 && reason.trim().length < 10}
                    placeholder="Warum wird der Zeitraum wieder geöffnet?"
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                  />
                </Field>
              </>
            )}
            {actionError ? <Alert tone="danger">{actionError}</Alert> : null}
          </ModalBody>
          <ModalFooter className="finance-period-dialog-actions">
            <ModalCancel disabled={saving} />
            {dialog === "lock" && !checkLoading && !checkError && check?.monthEnded && !check.canLock && !forceMode && canForce ? (
              <Button variant="danger" onClick={() => { setForceMode(true); setReason(""); }}>
                Trotzdem abschließen
              </Button>
            ) : null}
            {dialog === "lock" && check?.monthEnded && forceMode && !checkLoading && !checkError ? (
              <Button variant="danger" onClick={() => void confirmLock(true)} disabled={saving || reason.trim().length < 10} aria-busy={saving}>
                {saving ? "Wird gespeichert …" : "Mit offenen Punkten abschließen"}
              </Button>
            ) : null}
            {dialog === "lock" && check?.canLock && !forceMode ? (
              <Button variant="primary" onClick={() => void confirmLock(false)} disabled={saving || checkLoading || !reason.trim()} aria-busy={saving}>
                {saving ? "Wird gespeichert …" : "Zeitraum abschließen"}
              </Button>
            ) : null}
            {dialog === "unlock" ? (
              <Button variant="primary" onClick={() => void confirmUnlock()} disabled={saving || reason.trim().length < 10} aria-busy={saving}>
                {saving ? "Wird gespeichert …" : "Zeitraum entsperren"}
              </Button>
            ) : null}
          </ModalFooter>
        </Dialog>
      ) : null}
    </div>
  );
}

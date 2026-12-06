"use client";

import { useCallback, useEffect, useId, useState } from "react";
import { AlertTriangle, ChevronDown, CircleCheck, RefreshCw } from "lucide-react";
import { Alert, Button, ButtonLink, Field, ModalBody, ModalCancel, ModalFooter, ModalHeader, Row, Status } from "@/components/kit";
import { Dialog } from "@/components/ui/dialog";
import { useAccess } from "@/components/auth/AccessProvider";
import type { AccountingPeriodListItem } from "@/features/finance/actions/queries";
import { getPeriodCloseCheck, lockPeriodChecked, unlockPeriodChecked } from "@/features/finance/actions/period-close";
import type { PeriodCloseCheck } from "@/features/finance/schemas/period-close";
import { PERIOD_STATE_LABEL, closeSteps, openPoints, periodState } from "./period-state";

const monthFormatter = new Intl.DateTimeFormat("de-DE", {
  month: "long",
  year: "numeric",
});

function periodLabel(period: AccountingPeriodListItem) {
  return monthFormatter.format(new Date(period.year, period.month - 1, 1));
}

const endFormatter = new Intl.DateTimeFormat("de-DE", { dateStyle: "long", timeZone: "UTC" });

/** The last day of the month, written out ("30. November 2026"). */
function monthEnd(period: AccountingPeriodListItem) {
  return endFormatter.format(Date.UTC(period.year, period.month, 0));
}

/** What the person has to check before closing, one short line each with the place where it is fixed. */
function PeriodChecklist({ check, period }: { check: PeriodCloseCheck; period: AccountingPeriodListItem }) {
  /* The month's end is said once, in the line above the list. */
  const steps = closeSteps(check, monthEnd(period)).filter((step) => step.key !== "ended");
  return (
    <ol className="period-checklist" aria-label="Vor dem Abschließen prüfen">
      {steps.map((step) => (
        <li key={step.key} data-done={step.done}>
          <span className="period-checklist-mark" aria-hidden="true">{step.done ? "✓" : "!"}</span>
          <span className="period-checklist-copy">{step.title}</span>
          {!step.done && step.href ? (
            <ButtonLink size="sm" variant="secondary" href={step.href}>{step.linkLabel}</ButtonLink>
          ) : (
            <span className="sr-only">{step.done ? "Erledigt" : "Offen"}</span>
          )}
        </li>
      ))}
    </ol>
  );
}

/** One line on where the month stands, then the checklist. */
function PeriodCloseSummary({ check, period }: { check: PeriodCloseCheck; period: AccountingPeriodListItem }) {
  return (
    <>
      {!check.monthEnded ? (
        <Alert>
          Erst nach seinem Ende abschließbar, ab dem <time dateTime={check.closesAt}>{endFormatter.format(Date.UTC(period.year, period.month, 1))}</time>.
        </Alert>
      ) : check.canLock ? (
        <Alert tone="success" icon={<CircleCheck aria-hidden="true" />}>
          Alles erledigt.
        </Alert>
      ) : null}
      <PeriodChecklist check={check} period={period} />
    </>
  );
}

export function PeriodClosePanel({
  period,
  summary,
  defaultExpanded = false,
  onPeriodChanged,
  onNotice,
}: {
  period: AccountingPeriodListItem;
  /** The result of "check all due months", shown without opening the month. */
  summary?: PeriodCloseCheck;
  /** Opens the month right away, for the one the person should close next. */
  defaultExpanded?: boolean;
  onPeriodChanged: (periodId: string, status: AccountingPeriodListItem["status"], reason: string) => void;
  onNotice: (notice: string) => void;
}) {
  const { can } = useAccess();
  const [expanded, setExpanded] = useState(defaultExpanded);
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
  const known = check ?? summary;
  const points = known && state === "due" ? openPoints(known) : null;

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
      setCheckError("Die Prüfung vor dem Abschluss konnte nicht geladen werden. Versuche es noch einmal.");
      setCheckLoading(false);
    });
    return () => { active = false; };
  }, [applyCheckResult, expanded, period.id, period.status, checkVersion]);

  function openDialog(mode: "lock" | "unlock") {
    setDialog(mode);
    setForceMode(false);
    setReason(mode === "lock" ? "Monat geprüft und abgeschlossen" : "");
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
        ? `${label} ist abgeschlossen, obwohl noch etwas offen war.`
        : `${label} ist abgeschlossen.`);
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
      onNotice(`${label} ist wieder offen.`);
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
        subtitle={state === "locked" && period.lockedByName ? `Abgeschlossen von ${period.lockedByName}`
          : state === "running" || state === "upcoming" ? "Erst nach Monatsende abschließbar"
            : points === null ? undefined : points || "Nichts mehr offen"}
        trailing={<>
          {points === "" ? <Status tone="success">Bereit</Status>
            : state === "due" ? <Status tone="warning">{points ? "Offen" : PERIOD_STATE_LABEL.due}</Status>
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
          <div className="finance-period-check">
            {checkLoading ? (
              <span className="ui-inline-loading" role="status">
                <span className="ui-spinner" aria-hidden="true" /> Wird geprüft …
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
                  <Button variant={check.canLock ? "primary" : "secondary"} onClick={() => openDialog("lock")}>
                    {check.canLock ? "Monat abschließen" : "Trotzdem abschließen …"}
                  </Button>
                </div> : null}
              </>
            ) : null}
          </div>
        ) : expanded && period.status === "locked" ? (
          <div className="finance-period-check">
            <p>
              Abgeschlossen{period.lockedByName ? ` von ${period.lockedByName}` : ""}.
              {period.lockReason ? ` Grund: ${period.lockReason}` : ""}
            </p>
            {canUnlock ? (
              <div className="finance-period-check-actions">
                <Button size="sm" onClick={() => openDialog("unlock")}>Wieder öffnen</Button>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {dialog ? (
        <Dialog
          label={dialog === "lock" ? "Monat abschließen" : "Monat wieder öffnen"}
          size="md"
          onClose={closeDialog}
        >
          <ModalHeader
            title={dialog === "lock" ? `${label} abschließen?` : `${label} wieder öffnen?`}
            description={dialog === "lock"
              ? "Danach kann niemand mehr etwas in diesem Monat ändern."
              : "Danach kann in diesem Monat wieder gebucht werden."}
            closeDisabled={saving}
          />
          <ModalBody className="ui-form finance-period-dialog-body">
            {dialog === "lock" ? (
              checkLoading ? (
                <span className="ui-inline-loading" role="status">
                  <span className="ui-spinner" aria-hidden="true" /> Wird noch einmal geprüft …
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
                  {!check.canLock ? (
                    <Alert tone="warning" icon={<AlertTriangle aria-hidden="true" />}>
                      {check.monthEnded
                        ? `Noch offen: ${openPoints(check)}.`
                        : "Erst nach seinem Ende abschließbar."}
                    </Alert>
                  ) : null}
                  {check.monthEnded && forceMode ? (
                    <>
                      <Field
                        label="Warum schließt ihr trotzdem ab?"
                        hint="Mindestens zehn Zeichen. Steht im Änderungsverlauf."
                      >
                        <textarea
                          className="ui-input"
                          rows={3}
                          required
                          minLength={10}
                          maxLength={500}
                          aria-invalid={reason.trim().length > 0 && reason.trim().length < 10}
                          placeholder="z. B. Der Beleg kommt erst nächste Woche, die Ausgabe ist aber korrekt."
                          value={reason}
                          onChange={(event) => setReason(event.target.value)}
                        />
                      </Field>
                    </>
                  ) : check.canLock ? (
                    <Field label="Notiz" hint="Ein kurzer Satz. Steht im Änderungsverlauf.">
                      <textarea
                        className="ui-input"
                        rows={3}
                        required
                        maxLength={500}
                        placeholder="z. B. Monat geprüft und abgeschlossen"
                        value={reason}
                        onChange={(event) => setReason(event.target.value)}
                      />
                    </Field>
                  ) : null}
                </>
              ) : null
            ) : (
              <>
                <Field label="Warum öffnet ihr den Monat wieder?" hint="Mindestens zehn Zeichen. Steht im Änderungsverlauf.">
                  <textarea
                    className="ui-input"
                    rows={3}
                    required
                    minLength={10}
                    maxLength={500}
                    aria-invalid={reason.trim().length > 0 && reason.trim().length < 10}
                    placeholder="z. B. Ein Beleg wurde falsch zugeordnet."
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
                Trotzdem abschließen …
              </Button>
            ) : null}
            {dialog === "lock" && check?.monthEnded && forceMode && !checkLoading && !checkError ? (
              <Button variant="danger" onClick={() => void confirmLock(true)} disabled={saving || reason.trim().length < 10} aria-busy={saving}>
                {saving ? "Wird gespeichert …" : "Trotzdem abschließen"}
              </Button>
            ) : null}
            {dialog === "lock" && check?.canLock && !forceMode ? (
              <Button variant="primary" onClick={() => void confirmLock(false)} disabled={saving || checkLoading || !reason.trim()} aria-busy={saving}>
                {saving ? "Wird gespeichert …" : "Monat abschließen"}
              </Button>
            ) : null}
            {dialog === "unlock" ? (
              <Button variant="primary" onClick={() => void confirmUnlock()} disabled={saving || reason.trim().length < 10} aria-busy={saving}>
                {saving ? "Wird gespeichert …" : "Monat wieder öffnen"}
              </Button>
            ) : null}
          </ModalFooter>
        </Dialog>
      ) : null}
    </div>
  );
}

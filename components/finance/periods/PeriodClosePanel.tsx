"use client";

import { useCallback, useEffect, useId, useState } from "react";
import { AlertTriangle, ChevronDown, CircleCheck, RefreshCw } from "lucide-react";
import { Alert, Button, ButtonLink, Field, ModalBody, ModalCancel, ModalFooter, ModalHeader, Row, Section, Status } from "@/components/kit";
import { Dialog } from "@/components/ui/dialog";
import { useAccess } from "@/components/auth/AccessProvider";
import type { AccountingPeriodListItem } from "@/features/finance/actions/queries";
import { getPeriodCloseCheck, lockPeriodChecked, unlockPeriodChecked } from "@/features/finance/actions/period-close";
import type { PeriodCloseCheck } from "@/features/finance/schemas/period-close";
import { PERIOD_STATE_LABEL, closeSteps, nextStep, openPoints, periodState } from "./period-state";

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

/** What the person has to check before closing, each line with the place where it is fixed. */
function PeriodChecklist({ check, period }: { check: PeriodCloseCheck; period: AccountingPeriodListItem }) {
  const steps = closeSteps(check, monthEnd(period));
  return (
    <ol className="period-checklist" aria-label="Vor dem Abschließen prüfen">
      {steps.map((step) => (
        <li key={step.key} data-done={step.done}>
          <span className="period-checklist-mark" aria-hidden="true">{step.done ? "✓" : "!"}</span>
          <span className="period-checklist-copy">
            <b>{step.title}</b>
            <span>{step.detail}</span>
          </span>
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

function PeriodCloseSummary({ check, period }: { check: PeriodCloseCheck; period: AccountingPeriodListItem }) {
  return (
    <>
      {!check.monthEnded ? (
        <Alert>
          Der Monat ist erst nach seinem Ende abschließbar, also ab dem <time dateTime={check.closesAt}>{endFormatter.format(Date.UTC(period.year, period.month, 1))}</time>.
          Bis dahin kannst du schon alles vorbereiten.
        </Alert>
      ) : check.canLock ? (
        <Alert tone="success" icon={<CircleCheck aria-hidden="true" />}>
          <strong>Alles erledigt.</strong> Du kannst den Monat jetzt abschließen.
        </Alert>
      ) : (
        <Alert tone="warning" icon={<AlertTriangle aria-hidden="true" />}>
          Ein paar Dinge sind noch offen. Erledige sie, dann lässt sich der Monat abschließen.
        </Alert>
      )}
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
        ? `${label} ist abgeschlossen, obwohl noch Punkte offen waren. Das steht im Änderungsverlauf.`
        : `${label} ist abgeschlossen. Dort kann niemand mehr etwas ändern.`);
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
      onNotice(`${label} ist wieder offen. Es lässt sich dort wieder buchen.`);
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
        subtitle={state === "locked" && period.lockedByName ? `Abgeschlossen von ${period.lockedByName}` : points === null ? undefined : points || "Nichts mehr offen"}
        trailing={<>
          {points === "" ? <Status tone="success">Bereit zum Abschließen</Status>
            : state === "due" ? <Status tone="warning">{points ? "Noch etwas offen" : PERIOD_STATE_LABEL.due}</Status>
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
          <Section title="Vor dem Abschließen" className="finance-period-check">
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
                <p className="ui-muted">Wenn ihr einen Monat abschließt, kann danach niemand mehr Buchungen in diesem Monat anlegen, ändern oder löschen. Prüfe deshalb vorher diese Liste.</p>
                <PeriodCloseSummary check={check} period={period} />
                {check.monthEnded && canForce ? <div className="finance-period-check-actions">
                  {!check.canLock && nextStep(closeSteps(check, monthEnd(period))) ? (
                    <span>Nächster Schritt: {nextStep(closeSteps(check, monthEnd(period)))?.linkLabel}.</span>
                  ) : null}
                  <Button variant={check.canLock ? "primary" : "secondary"} onClick={() => openDialog("lock")}>
                    {check.canLock ? "Monat abschließen" : "Trotzdem abschließen …"}
                  </Button>
                </div> : null}
              </>
            ) : null}
          </Section>
        ) : expanded && period.status === "locked" ? (
          <Section title="Dieser Monat ist abgeschlossen" className="finance-period-check">
            <p>Dort kann niemand mehr Buchungen anlegen, ändern oder löschen.</p>
            {period.lockedByName ? <p>Abgeschlossen von {period.lockedByName}.</p> : null}
            {period.lockReason ? <p>Grund: {period.lockReason}</p> : null}
            {canUnlock ? (
              <div className="finance-period-check-actions">
                <span>Nur wenn wirklich etwas korrigiert werden muss. Du musst dafür einen Grund angeben.</span>
                <Button size="sm" onClick={() => openDialog("unlock")}>Monat wieder öffnen</Button>
              </div>
            ) : null}
          </Section>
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
              ? "Danach kann niemand mehr Buchungen in diesem Monat anlegen, ändern oder löschen. Nur ein Administrator kann ihn wieder öffnen, und das steht im Änderungsverlauf."
              : "Danach kann in diesem Monat wieder gebucht und geändert werden. Bereits gespeicherte Buchungen bleiben, wie sie sind."}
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
                  <PeriodCloseSummary check={check} period={period} />
                  {check.monthEnded && forceMode ? (
                    <>
                      <Alert tone="warning" icon={<AlertTriangle aria-hidden="true" />}>
                        <strong>Du schließt ab, obwohl noch etwas offen ist.</strong> Das ist eine Ausnahme. Sie wird mit den offenen Punkten und deinem Grund im Änderungsverlauf festgehalten.
                      </Alert>
                      <Field
                        label="Warum schließt ihr trotzdem ab?"
                        hint="Mindestens zehn Zeichen. Der Grund steht im Änderungsverlauf."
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
                    <Field label="Notiz zum Abschluss" hint="Ein kurzer Satz genügt. Er steht im Änderungsverlauf.">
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
                <Alert tone="warning" icon={<AlertTriangle aria-hidden="true" />}>
                  Der Monat wird wieder geöffnet. Alle Änderungen danach stehen wieder im Änderungsverlauf.
                </Alert>
                <Field label="Warum öffnet ihr den Monat wieder?" hint="Mindestens zehn Zeichen. Der Grund steht im Änderungsverlauf.">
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

"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Alert, Button, Card, Field, SkeletonRows } from "@/components/kit";
import { LoadingStatus } from "@/components/ui/loading-state";
import { getFinanceControls, saveFinanceControls, type FinanceControlSettings } from "@/features/finance/actions/controls";
import { useAccess } from "@/components/auth/AccessProvider";

function euroInputFromMinor(value: string | null) {
  if (value === null) return "";
  const minor = BigInt(value);
  return `${minor / BigInt(100)},${(minor % BigInt(100)).toString().padStart(2, "0")}`;
}

export function FinanceControlsCard() {
  const { can } = useAccess();
  const editable = can("manageFinanceControls");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState("");
  const [fourEyes, setFourEyes] = useState(true);
  const [receiptEnabled, setReceiptEnabled] = useState(true);
  const [receiptEuro, setReceiptEuro] = useState("25,00");
  const [cashCountEnabled, setCashCountEnabled] = useState(true);
  const [cashCountEuro, setCashCountEuro] = useState("50,00");
  const [reminderDays, setReminderDays] = useState("7");

  const applyControls = useCallback((data: FinanceControlSettings) => {
    setFourEyes(data.fourEyes);
    setReceiptEnabled(data.receiptRequiredAboveMinor !== null);
    setReceiptEuro(euroInputFromMinor(data.receiptRequiredAboveMinor));
    setCashCountEnabled(data.cashCountConfirmAboveMinor !== null);
    setCashCountEuro(euroInputFromMinor(data.cashCountConfirmAboveMinor));
    setReminderDays(String(data.receiptReminderDays));
  }, []);

  async function loadControls() {
    setLoading(true);
    setLoadError("");
    try {
      const result = await getFinanceControls();
      if (!result.success) {
        setLoadError("Die Kontrollen konnten nicht geladen werden.");
        return;
      }
      applyControls(result.data);
    } catch {
      setLoadError("Die Kontrollen konnten nicht geladen werden.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    getFinanceControls()
      .then((result) => {
        if (!active) return;
        if (!result.success) {
          setLoadError("Die Kontrollen konnten nicht geladen werden.");
          return;
        }
        applyControls(result.data);
      })
      .catch(() => {
        if (active) setLoadError("Die Kontrollen konnten nicht geladen werden.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [applyControls]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editable || saving) return;
    const days = Number(reminderDays);
    if (!Number.isInteger(days) || days < 1 || days > 90) {
      setStatus("Bitte 1 bis 90 Tage eingeben.");
      return;
    }
    setSaving(true);
    setStatus("");
    try {
      const result = await saveFinanceControls({
        fourEyes,
        receiptRequiredAboveEuro: receiptEnabled ? receiptEuro : null,
        cashCountConfirmAboveEuro: cashCountEnabled ? cashCountEuro : null,
        receiptReminderDays: days,
      });
      if (result.success) await loadControls();
      setStatus(result.success ? "Kontrollen gespeichert." : result.error.message);
    } catch {
      setStatus("Die Kontrollen konnten nicht gespeichert werden.");
    } finally {
      setSaving(false);
    }
  }

  const locked = loading || !editable;
  const toggle = (title: string, text: string, checked: boolean, apply: (value: boolean) => void) => (
    <label className="admin-control-toggle">
      <span className="ui-role">
        <b>{title}</b>
        <span className="ui-muted">{text}</span>
      </span>
      <input type="checkbox" role="switch" className="ui-switch" checked={checked} disabled={locked} onChange={(event) => { apply(event.target.checked); setStatus(""); }} />
    </label>
  );
  const amount = (label: string, value: string, apply: (value: string) => void, placeholder: string) => (
    <Field label={label} className="admin-control-value">
      <input className="ui-input ui-input-on-card" inputMode="decimal" autoComplete="off" placeholder={placeholder} value={value} disabled={locked} onChange={(event) => { apply(event.target.value); setStatus(""); }} />
    </Field>
  );

  return (
    <Card title="Finanzkontrollen" description={editable ? "Wann ein Beleg Pflicht ist und wann eine zweite Person gebraucht wird." : "Nur Administratoren ändern diese Regeln."}>
      <LoadingStatus loading={loading} label="Kontrollen werden geladen…" />
      {loadError ? (
        <Alert tone="danger" action={<Button size="sm" onClick={() => { void loadControls(); }}>Erneut laden</Button>}>
          {loadError}
        </Alert>
      ) : null}
      {loading ? <SkeletonRows rows={4} label="Kontrollen werden geladen…" /> : null}
      {!loadError && !loading ? (
        <form className="admin-controls" onSubmit={(event) => { void submit(event); }} aria-busy={saving} noValidate>
          <div className="admin-control">
            {toggle("Vier-Augen-Prinzip", "Eigene Belege und Buchungen gibt eine zweite prüfberechtigte Person frei, solange es eine gibt.", fourEyes, setFourEyes)}
          </div>
          <div className="admin-control">
            {toggle("Belegpflicht", "Ausgaben ab dem Betrag brauchen einen geprüften Beleg.", receiptEnabled, setReceiptEnabled)}
            {receiptEnabled ? amount("Beleg ab (Euro)", receiptEuro, setReceiptEuro, "25,00") : null}
          </div>
          <div className="admin-control">
            {toggle("Kassenbestätigung", "Bei einer Abweichung oder einem Bestand über dem Betrag bestätigt eine zweite Person den Kassensturz.", cashCountEnabled, setCashCountEnabled)}
            {cashCountEnabled ? amount("Bestätigung ab (Euro)", cashCountEuro, setCashCountEuro, "50,00") : null}
          </div>
          <div className="admin-control">
            <span className="ui-role">
              <b>Hinweis bei fehlendem Beleg</b>
              <span className="ui-muted">Erscheint nach dieser Zeit in Abi Vault. Es wird keine E-Mail verschickt.</span>
            </span>
            <Field label="Nach Tagen (1 bis 90)" className="admin-control-value">
              <input className="ui-input ui-input-on-card" inputMode="numeric" autoComplete="off" maxLength={2} value={reminderDays} disabled={locked} onChange={(event) => { setReminderDays(event.target.value.replace(/\D/g, "")); setStatus(""); }} />
            </Field>
          </div>

          {editable ? (
            <div className="ui-form-actions">
              <span className="ui-card-foot-hint" role="status" aria-live="polite">{status}</span>
              <Button type="submit" variant="primary" disabled={saving} aria-busy={saving}>
                {saving ? "Wird gespeichert …" : "Kontrollen speichern"}
              </Button>
            </div>
          ) : null}
        </form>
      ) : null}
    </Card>
  );
}

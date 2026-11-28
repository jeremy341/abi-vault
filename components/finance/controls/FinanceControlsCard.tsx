"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Alert, Button, Card, Field, Select } from "@/components/kit";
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
    setSaving(true);
    setStatus("");
    try {
      const result = await saveFinanceControls({
        fourEyes,
        receiptRequiredAboveEuro: receiptEnabled ? receiptEuro : null,
        cashCountConfirmAboveEuro: cashCountEnabled ? cashCountEuro : null,
        receiptReminderDays: Number(reminderDays),
      });
      setStatus(result.success ? "Kontrollen gespeichert." : "Die Kontrollen konnten nicht gespeichert werden.");
      if (result.success) await loadControls();
    } catch {
      setStatus("Die Kontrollen konnten nicht gespeichert werden.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card title="Kontrollen" description={editable ? "Lege fest, wann eine zweite Person gebraucht wird." : "Die Kontrollen sind für dich nur lesbar."}>
      <LoadingStatus loading={loading} label="Kontrollen werden geladen…" />
      {loadError ? (
        <Alert tone="danger" action={<Button size="sm" onClick={() => { void loadControls(); }}>Erneut laden</Button>}>
          {loadError}
        </Alert>
      ) : null}
      {!loadError && !loading ? (
        <form className="finance-controls-form" onSubmit={(event) => { void submit(event); }} aria-busy={loading || saving}>
          <label className="finance-control-setting">
            <span className="finance-control-copy">
              <b>Vier-Augen-Prinzip</b>
              <span>Wer einen Beleg hochgeladen oder die Buchung angelegt hat, kann ihn nicht selbst freigeben, solange eine zweite prüfberechtigte Person verfügbar ist.</span>
            </span>
            <input type="checkbox" role="switch" className="ui-switch" checked={fourEyes} disabled={loading || !editable} onChange={(event) => { setFourEyes(event.target.checked); setStatus(""); }} />
          </label>

          <div className="finance-control-setting finance-control-field">
            <span className="finance-control-copy">
              <b>Belegpflicht</b>
              <span>Ausgaben über diesem Betrag brauchen einen geprüften Beleg. „Aus“ schaltet die Pflicht ab.</span>
            </span>
            <div className="finance-control-inputs">
              <Field label="Belege ab">
                <Select
                  aria-label="Belege ab"
                  value={receiptEnabled ? "amount" : "off"}
                  disabled={loading || !editable}
                  onChange={(value) => { setReceiptEnabled(value === "amount"); setStatus(""); }}
                  options={[{ value: "amount", label: "Schwellenwert" }, { value: "off", label: "Aus" }]}
                />
              </Field>
              {receiptEnabled ? (
                <Field label="Betrag in Euro">
                  <input className="ui-input" inputMode="decimal" autoComplete="off" placeholder="25,00" value={receiptEuro} disabled={loading || !editable} onChange={(event) => { setReceiptEuro(event.target.value); setStatus(""); }} />
                </Field>
              ) : null}
            </div>
          </div>

          <div className="finance-control-setting finance-control-field">
            <span className="finance-control-copy">
              <b>Kassenbestätigung</b>
              <span>Bei einer Abweichung oder einem Kassenbestand über diesem Betrag muss eine zweite Person bestätigen. „Aus“ schaltet die Schwelle ab.</span>
            </span>
            <div className="finance-control-inputs">
              <Field label="Bestätigung ab">
                <Select
                  aria-label="Bestätigung ab"
                  value={cashCountEnabled ? "amount" : "off"}
                  disabled={loading || !editable}
                  onChange={(value) => { setCashCountEnabled(value === "amount"); setStatus(""); }}
                  options={[{ value: "amount", label: "Schwellenwert" }, { value: "off", label: "Aus" }]}
                />
              </Field>
              {cashCountEnabled ? (
                <Field label="Betrag in Euro">
                  <input className="ui-input" inputMode="decimal" autoComplete="off" placeholder="50,00" value={cashCountEuro} disabled={loading || !editable} onChange={(event) => { setCashCountEuro(event.target.value); setStatus(""); }} />
                </Field>
              ) : null}
            </div>
          </div>

          <div className="finance-control-setting finance-control-field">
            <span className="finance-control-copy">
              <b>Erinnerung bei fehlendem Beleg</b>
              <span>Nach dieser Anzahl Tagen erscheint der Hinweis „Beleg fehlt seit … Tagen“ in Abi Vault. Es wird keine E-Mail verschickt.</span>
            </span>
            <Field label="Tage bis zum Hinweis">
              <input className="ui-input finance-control-days" type="number" min={1} max={90} step={1} inputMode="numeric" value={reminderDays} disabled={loading || !editable} onChange={(event) => { setReminderDays(event.target.value); setStatus(""); }} />
            </Field>
          </div>

          {editable ? (
            <div className="finance-control-actions">
              <span role="status" aria-live="polite">{status}</span>
              <Button type="submit" variant="primary" disabled={loading || saving} aria-busy={saving}>
                {saving ? "Wird gespeichert …" : "Kontrollen speichern"}
              </Button>
            </div>
          ) : null}
        </form>
      ) : null}
    </Card>
  );
}

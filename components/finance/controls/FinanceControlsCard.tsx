"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Alert, Button, Card, SkeletonRows } from "@/components/kit";
import { LoadingStatus } from "@/components/ui/loading-state";
import { getFinanceControls, saveFinanceControls } from "@/features/finance/actions/controls";
import { useAccess } from "@/components/auth/AccessProvider";
import {
  RECOMMENDED_CONTROLS,
  cashCountExample,
  changeSentence,
  describeChanges,
  describeValues,
  formFromSettings,
  matchesRecommended,
  parseEuroInput,
  receiptExample,
  recommendedValues,
  reminderExample,
  sameControls,
  toPayload,
  validateControls,
  type ControlsForm,
} from "./controls-logic";
import { SaveBar, SettingGroup, SettingRow, SettingSwitch, SettingValue, UnitInput } from "./SettingsUi";

const FORM_ID = "finance-controls-form";

/** `barSlot`: where the save bar is drawn (a container of the page). */
export function FinanceControlsCard({ barSlot = null }: { barSlot?: HTMLElement | null }) {
  const { can } = useAccess();
  const editable = can("manageFinanceControls");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState("");
  const [form, setForm] = useState<ControlsForm>(RECOMMENDED_CONTROLS);
  const [saved, setSaved] = useState<ControlsForm>(RECOMMENDED_CONTROLS);
  const [understood, setUnderstood] = useState(false);
  const [showErrors, setShowErrors] = useState(false);

  const applyControls = useCallback((next: ControlsForm) => {
    setForm(next);
    setSaved(next);
    setUnderstood(false);
    setShowErrors(false);
  }, []);

  const loadControls = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const result = await getFinanceControls();
      if (!result.success) {
        setLoadError("Die Regeln konnten nicht geladen werden. Versuche es gleich noch einmal.");
        return;
      }
      applyControls(formFromSettings(result.data));
    } catch {
      setLoadError("Die Regeln konnten nicht geladen werden. Versuche es gleich noch einmal.");
    } finally {
      setLoading(false);
    }
  }, [applyControls]);

  useEffect(() => {
    let active = true;
    getFinanceControls()
      .then((result) => {
        if (!active) return;
        if (!result.success) {
          setLoadError("Die Regeln konnten nicht geladen werden. Versuche es gleich noch einmal.");
          return;
        }
        applyControls(formFromSettings(result.data));
      })
      .catch(() => {
        if (active) setLoadError("Die Regeln konnten nicht geladen werden. Versuche es gleich noch einmal.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [applyControls]);

  const errors = useMemo(() => validateControls(form), [form]);
  const hasErrors = Object.keys(errors).length > 0;
  const dirty = !sameControls(form, saved);
  const changes = useMemo(() => (dirty && !hasErrors ? describeChanges(saved, form) : []), [dirty, hasErrors, saved, form]);
  const loosening = changes.some((change) => change.loosens);

  /* The "Gespeichert" message goes away by itself. A failed save keeps its message while the changes are still open. */
  useEffect(() => {
    if (!status || dirty) return;
    const timer = window.setTimeout(() => setStatus(""), 5000);
    return () => window.clearTimeout(timer);
  }, [status, dirty]);

  function edit(patch: Partial<ControlsForm>) {
    setForm((current) => ({ ...current, ...patch }));
    setUnderstood(false);
    setStatus("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editable || saving || !dirty) return;
    if (hasErrors) {
      setShowErrors(true);
      return;
    }
    if (loosening && !understood) return;
    setSaving(true);
    setStatus("");
    try {
      const result = await saveFinanceControls(toPayload(form));
      if (result.success) {
        await loadControls();
        setStatus("Gespeichert. Die neuen Regeln gelten ab jetzt.");
      } else {
        setStatus(result.error.message);
      }
    } catch {
      setStatus("Die Regeln konnten nicht gespeichert werden. Prüfe deine Verbindung und versuche es noch einmal.");
    } finally {
      setSaving(false);
    }
  }

  const locked = loading || !editable;
  const days = Number(form.reminderDays);
  const daysValid = !errors.reminderDays;
  const receiptMinor = form.receiptEnabled ? parseEuroInput(form.receiptEuro) : null;
  const cashMinor = form.cashCountEnabled ? parseEuroInput(form.cashCountEuro) : null;
  const recommended = recommendedValues();
  const current = describeValues(saved);

  if (loading) {
    return (
      <Card>
        <LoadingStatus loading label="Regeln werden geladen…" />
        <SkeletonRows rows={4} label="Regeln werden geladen…" />
      </Card>
    );
  }

  if (loadError) {
    return (
      <Alert tone="danger" action={<Button size="sm" onClick={() => { void loadControls(); }}>Erneut laden</Button>}>
        {loadError}
      </Alert>
    );
  }

  if (!editable) {
    /* Whoever may look but not change sees the same rows, with the values as plain text. */
    return (
      <div className="ui-stack">
        <SettingGroup title="Belege">
          <SettingRow label="Beleg ab welchem Betrag?" hint="Sonst steht dort „Beleg fehlt“."><SettingValue>{current.receipt}</SettingValue></SettingRow>
          <SettingRow label="Wann wird „Beleg fehlt“ rot?" hint="So lange nach der Buchung."><SettingValue>{current.reminder}</SettingValue></SettingRow>
        </SettingGroup>
        <SettingGroup title="Kasse">
          <SettingRow label="Kassensturz bestätigen lassen?" hint="Eine zweite Person prüft die Zählung."><SettingValue>{current.cashCount}</SettingValue></SettingRow>
        </SettingGroup>
        <SettingGroup title="Sicherheit">
          <SettingRow label="Zweite Person gibt Belege frei?" hint="Niemand gibt den eigenen Beleg frei."><SettingValue>{current.fourEyes}</SettingValue></SettingRow>
        </SettingGroup>
        <p className="set-note">Nur Administratoren können diese Regeln ändern.</p>
      </div>
    );
  }

  const receiptDiffers = !(form.receiptEnabled && receiptMinor === parseEuroInput(RECOMMENDED_CONTROLS.receiptEuro));
  const reminderDiffers = !daysValid || days !== Number(RECOMMENDED_CONTROLS.reminderDays);
  const cashDiffers = !(form.cashCountEnabled && cashMinor === parseEuroInput(RECOMMENDED_CONTROLS.cashCountEuro));
  const fourEyesDiffers = form.fourEyes !== RECOMMENDED_CONTROLS.fourEyes;
  const barOpen = dirty || Boolean(status);

  return (
    <form id={FORM_ID} className="ui-stack" onSubmit={(event) => { void submit(event); }} aria-busy={saving} noValidate>
      <SettingGroup
        title="Belege"
        actions={matchesRecommended(form) ? null : (
          <Button size="sm" variant="ghost" disabled={locked || saving} onClick={() => edit({ ...RECOMMENDED_CONTROLS })}>
            Empfohlene Werte einsetzen
          </Button>
        )}
      >
        <SettingRow
          label="Beleg ab welchem Betrag?"
          hint="Fehlt er, lässt sich der Monat nicht abschließen."
          marker={receiptDiffers ? `Empfohlen: ${recommended.receipt}` : undefined}
          error={showErrors ? errors.receiptEuro : undefined}
          more={(
            <>
              <p>Hat eine Ausgabe keinen geprüften Beleg, steht dort „Beleg fehlt“. Solange das so ist, lässt sich der Monat nicht abschließen. Eine 0 heißt: jede Ausgabe braucht einen Beleg.</p>
              {receiptMinor !== null ? <p>{receiptExample(receiptMinor)}</p> : !form.receiptEnabled ? <p>Beispiel: Auch eine Ausgabe von 500,00 € braucht dann keinen Beleg. Das ist nur sinnvoll, wenn ihr anders nachweist, wofür das Geld ausgegeben wurde.</p> : null}
              <p>Betrifft: alle Ausgaben, auch schon gebuchte.</p>
            </>
          )}
        >
          <SettingSwitch label="Beleg ab einem Betrag verlangen" checked={form.receiptEnabled} disabled={locked} onChange={(value) => edit({ receiptEnabled: value })} />
          {form.receiptEnabled ? (
            <UnitInput unit="€" aria-label="Ausgaben über (in Euro) brauchen einen Beleg" inputMode="decimal" autoComplete="off" placeholder="25,00" value={form.receiptEuro} disabled={locked} aria-invalid={showErrors && Boolean(errors.receiptEuro)} onChange={(event) => edit({ receiptEuro: event.target.value })} />
          ) : null}
        </SettingRow>

        <SettingRow
          label="Wann wird „Beleg fehlt“ rot?"
          labelFor="finance-reminder-days"
          hint="So viele Tage nach der Buchung."
          marker={reminderDiffers ? `Empfohlen: ${RECOMMENDED_CONTROLS.reminderDays} Tage` : undefined}
          error={showErrors ? errors.reminderDays : undefined}
          more={(
            <>
              <p>Zuerst ist der Hinweis „Beleg fehlt“ nur eine Erinnerung. Nach dieser Zeit wird er rot, damit ihr ihn nicht vergesst. Du kannst 1 bis 90 Tage wählen.</p>
              {daysValid ? <p>{reminderExample(days)}</p> : null}
              <p>Betrifft: alle, die Buchungen und Belege sehen. Es wird keine E-Mail verschickt.</p>
            </>
          )}
        >
          <UnitInput unit="Tage" width="days" id="finance-reminder-days" inputMode="numeric" autoComplete="off" maxLength={2} value={form.reminderDays} disabled={locked} aria-invalid={showErrors && Boolean(errors.reminderDays)} onChange={(event) => edit({ reminderDays: event.target.value.replace(/\D/g, "") })} />
        </SettingRow>
      </SettingGroup>

      <SettingGroup title="Kasse">
        <SettingRow
          label="Kassensturz bestätigen lassen?"
          hint="Eine zweite Person prüft die Zählung."
          marker={cashDiffers ? `Empfohlen: ${recommended.cashCount.toLowerCase()}` : undefined}
          error={showErrors ? errors.cashCountEuro : undefined}
          more={(
            <>
              <p>Beim Kassensturz zählt ihr das Bargeld und vergleicht es mit dem, was in Abi Vault steht. Ab dem Betrag zählt nicht eine Person allein: Eine zweite Person im Finanzteam bestätigt das Ergebnis. Bei einem Fehlbetrag oder Überschuss ist die Bestätigung immer nötig.</p>
              {cashMinor !== null ? <p>{cashCountExample(cashMinor)}</p> : !form.cashCountEnabled ? <p>Beispiel: Ein Kassensturz wird nie von einer zweiten Person bestätigt, auch nicht bei einem Fehlbetrag.</p> : null}
              <p>Betrifft: alle, die den Kassensturz machen.</p>
            </>
          )}
        >
          <SettingSwitch label="Zweite Person bestätigt den Kassensturz" checked={form.cashCountEnabled} disabled={locked} onChange={(value) => edit({ cashCountEnabled: value })} />
          {form.cashCountEnabled ? (
            <UnitInput unit="€" aria-label="Bestätigung bei mehr als (in Euro)" inputMode="decimal" autoComplete="off" placeholder="50,00" value={form.cashCountEuro} disabled={locked} aria-invalid={showErrors && Boolean(errors.cashCountEuro)} onChange={(event) => edit({ cashCountEuro: event.target.value })} />
          ) : null}
        </SettingRow>
      </SettingGroup>

      <SettingGroup title="Sicherheit">
        <SettingRow
          label="Zweite Person gibt Belege frei?"
          labelFor="finance-four-eyes"
          inline
          hint="Niemand gibt den eigenen Beleg frei."
          marker={fourEyesDiffers ? `Empfohlen: ${recommended.fourEyes.toLowerCase()}` : undefined}
          more={(
            <>
              <p>Wer einen Beleg hochlädt oder die Buchung angelegt hat, gibt ihn nicht selbst frei. Das macht eine andere Person mit Prüfrecht. Gibt es keine zweite, darf die Person ihn trotzdem freigeben, damit nichts blockiert.</p>
              <p>{form.fourEyes
                ? "Beispiel: Mia lädt den Beleg für die Pizza hoch. Freigeben muss ihn Jonas, nicht Mia."
                : "Beispiel: Mia lädt den Beleg für die Pizza hoch und gibt ihn gleich selbst frei. Niemand sonst schaut drauf."}</p>
              <p>Betrifft: alle mit Prüfrecht (Administratoren und Prüfer).</p>
            </>
          )}
        >
          <SettingSwitch id="finance-four-eyes" label="Ja, eine zweite Person gibt Belege frei" checked={form.fourEyes} disabled={locked} onChange={(value) => edit({ fourEyes: value })} />
        </SettingRow>
      </SettingGroup>

      <SaveBar
        slot={barSlot}
        open={barOpen}
        label="Regeln speichern"
        form={FORM_ID}
        saving={saving}
        saveDisabled={!dirty || (loosening && !understood)}
        onDiscard={dirty ? () => { setForm(saved); setShowErrors(false); setUnderstood(false); setStatus(""); } : undefined}
      >
        {dirty ? (
          <>
            {changes.length ? (
              <ul className="set-bar-list">
                {changes.map((change) => <li key={change.key} data-loosens={change.loosens}><b>{change.title}:</b> {changeSentence(change)}</li>)}
              </ul>
            ) : (
              <p className="set-bar-text">{showErrors && hasErrors ? "Bitte korrigiere die markierten Felder." : "Du hast Änderungen, die noch nicht gespeichert sind."}</p>
            )}
            {loosening ? (
              <label className="set-confirm">
                <input type="checkbox" checked={understood} onChange={(event) => setUnderstood(event.target.checked)} />
                <span>Ich habe gelesen, was sich ändert, und lockere die Regeln.</span>
              </label>
            ) : null}
            {status ? <p className="set-bar-text" role="status">{status}</p> : null}
          </>
        ) : (
          <p className="set-bar-text" role="status">{status}</p>
        )}
      </SaveBar>
    </form>
  );
}

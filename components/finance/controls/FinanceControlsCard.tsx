"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import { Alert, Badge, Button, Card, Field, SkeletonRows } from "@/components/kit";
import { LoadingStatus } from "@/components/ui/loading-state";
import { getFinanceControls, saveFinanceControls } from "@/features/finance/actions/controls";
import { useAccess } from "@/components/auth/AccessProvider";
import {
  RECOMMENDED_CONTROLS,
  cashCountExample,
  describeChanges,
  describeRules,
  formFromSettings,
  matchesRecommended,
  parseEuroInput,
  receiptExample,
  reminderExample,
  sameControls,
  toPayload,
  validateControls,
  type ControlsForm,
} from "./controls-logic";

type Setting = {
  title: string;
  /** One sentence: what does this rule do? */
  effect: string;
  /** Who feels the rule. */
  who: string;
  recommended: boolean;
  children: ReactNode;
  example?: string;
};

function SettingBlock({ title, effect, who, recommended, example, children }: Setting) {
  return (
    <div className="settings-item">
      <div className="settings-item-head">
        <h3 className="settings-item-title">{title}</h3>
        {recommended ? <Badge>Empfohlen</Badge> : null}
      </div>
      <p className="settings-item-effect">{effect}</p>
      <div className="settings-item-controls">{children}</div>
      {example ? <p className="settings-item-example">{example}</p> : null}
      <p className="settings-item-who">Betrifft: {who}</p>
    </div>
  );
}

function Switch({ label, checked, disabled, onChange }: { label: string; checked: boolean; disabled: boolean; onChange: (value: boolean) => void }) {
  return (
    <label className="settings-switch">
      <input type="checkbox" role="switch" className="ui-switch" checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

/** Who may open the page but not change the rules sees them as sentences. */
function ReadOnlyRules({ form }: { form: ControlsForm }) {
  return (
    <ul className="settings-rules">
      {describeRules(form).map((line) => <li key={line}>{line}</li>)}
    </ul>
  );
}

export function FinanceControlsCard() {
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
  const receiptMinor = form.receiptEnabled ? parseEuroInput(form.receiptEuro) : null;
  const cashMinor = form.cashCountEnabled ? parseEuroInput(form.cashCountEuro) : null;
  const days = Number(form.reminderDays);
  const daysValid = !errors.reminderDays;

  if (loading) {
    return (
      <Card title="Regeln für Belege und Kasse" description="Die Regeln werden geladen …">
        <LoadingStatus loading label="Regeln werden geladen…" />
        <SkeletonRows rows={4} label="Regeln werden geladen…" />
      </Card>
    );
  }

  if (loadError) {
    return (
      <Card title="Regeln für Belege und Kasse">
        <Alert tone="danger" action={<Button size="sm" onClick={() => { void loadControls(); }}>Erneut laden</Button>}>
          {loadError}
        </Alert>
      </Card>
    );
  }

  if (!editable) {
    return (
      <Card title="Regeln für Belege und Kasse" description="Diese Regeln gelten für eure Klassenkasse. Nur Administratoren können sie ändern.">
        <ReadOnlyRules form={saved} />
      </Card>
    );
  }

  return (
    <form className="ui-stack" onSubmit={(event) => { void submit(event); }} aria-busy={saving} noValidate>
      <div className="settings-intro">
        <h2 className="settings-intro-title">Regeln für Belege und Kasse</h2>
        <p>
          Das sind die Spielregeln für euer Geld. Sie gelten für alle im Finanzteam, sofort und für die ganze Klasse.
          Wenn du unsicher bist, nimm die empfohlenen Werte.
        </p>
        <div className="settings-intro-actions">
          {matchesRecommended(form) ? (
            <span className="settings-ok">Alle Regeln entsprechen den empfohlenen Werten.</span>
          ) : (
            <Button size="sm" variant="secondary" disabled={locked || saving} onClick={() => edit({ ...RECOMMENDED_CONTROLS })}>
              Empfohlene Werte einsetzen
            </Button>
          )}
        </div>
      </div>

      <Card title="Belege" description="Ein Beleg ist der Nachweis für eine Ausgabe, zum Beispiel ein Kassenzettel oder eine Rechnung.">
        <SettingBlock
          title="Ab welchem Betrag braucht eine Ausgabe einen Beleg?"
          effect="Hat eine Ausgabe keinen geprüften Beleg, steht dort „Beleg fehlt“. Solange das so ist, lässt sich der Monat nicht abschließen."
          who="alle Ausgaben, auch schon gebuchte"
          recommended={form.receiptEnabled && receiptMinor === parseEuroInput(RECOMMENDED_CONTROLS.receiptEuro)}
          example={receiptMinor !== null ? receiptExample(receiptMinor) : form.receiptEnabled ? undefined : "Beispiel: Auch eine Ausgabe von 500,00 € braucht dann keinen Beleg. Das ist nur sinnvoll, wenn ihr anders nachweist, wofür das Geld ausgegeben wurde."}
        >
          <Switch label="Beleg ab einem Betrag verlangen" checked={form.receiptEnabled} disabled={locked} onChange={(value) => edit({ receiptEnabled: value })} />
          {form.receiptEnabled ? (
            <Field label="Ausgaben über (in Euro)" hint={`Empfohlen: ${RECOMMENDED_CONTROLS.receiptEuro} €. Eine 0 heißt: jede Ausgabe braucht einen Beleg.`} error={showErrors ? errors.receiptEuro : undefined} className="settings-amount">
              <input className="ui-input ui-input-on-card" inputMode="decimal" autoComplete="off" placeholder="25,00" value={form.receiptEuro} disabled={locked} aria-invalid={showErrors && Boolean(errors.receiptEuro)} onChange={(event) => edit({ receiptEuro: event.target.value })} />
            </Field>
          ) : null}
        </SettingBlock>

        <SettingBlock
          title="Nach wie vielen Tagen soll ein fehlender Beleg rot werden?"
          effect="Zuerst ist der Hinweis „Beleg fehlt“ nur eine Erinnerung. Nach dieser Zeit wird er rot, damit ihr ihn nicht vergesst."
          who="alle, die Buchungen und Belege sehen. Es wird keine E-Mail verschickt."
          recommended={Number(form.reminderDays) === Number(RECOMMENDED_CONTROLS.reminderDays)}
          example={daysValid ? reminderExample(days) : undefined}
        >
          <Field label="Nach wie vielen Tagen? (1 bis 90)" hint={`Empfohlen: ${RECOMMENDED_CONTROLS.reminderDays} Tage`} error={showErrors ? errors.reminderDays : undefined} className="settings-amount">
            <input className="ui-input ui-input-on-card" inputMode="numeric" autoComplete="off" maxLength={2} value={form.reminderDays} disabled={locked} aria-invalid={showErrors && Boolean(errors.reminderDays)} onChange={(event) => edit({ reminderDays: event.target.value.replace(/\D/g, "") })} />
          </Field>
        </SettingBlock>
      </Card>

      <Card title="Kasse" description="Beim Kassensturz zählt ihr das Bargeld und vergleicht es mit dem, was in Abi Vault steht.">
        <SettingBlock
          title="Ab wie viel Geld muss eine zweite Person den Kassensturz bestätigen?"
          effect="Dann zählt nicht eine Person allein: Eine zweite Person im Finanzteam bestätigt das Ergebnis. Bei einem Fehlbetrag oder Überschuss ist die Bestätigung immer nötig."
          who="alle, die den Kassensturz machen"
          recommended={form.cashCountEnabled && cashMinor === parseEuroInput(RECOMMENDED_CONTROLS.cashCountEuro)}
          example={cashMinor !== null ? cashCountExample(cashMinor) : form.cashCountEnabled ? undefined : "Beispiel: Ein Kassensturz wird nie von einer zweiten Person bestätigt, auch nicht bei einem Fehlbetrag."}
        >
          <Switch label="Zweite Person bestätigt den Kassensturz" checked={form.cashCountEnabled} disabled={locked} onChange={(value) => edit({ cashCountEnabled: value })} />
          {form.cashCountEnabled ? (
            <Field label="Bestätigung bei mehr als (in Euro)" hint={`Empfohlen: ${RECOMMENDED_CONTROLS.cashCountEuro} €`} error={showErrors ? errors.cashCountEuro : undefined} className="settings-amount">
              <input className="ui-input ui-input-on-card" inputMode="decimal" autoComplete="off" placeholder="50,00" value={form.cashCountEuro} disabled={locked} aria-invalid={showErrors && Boolean(errors.cashCountEuro)} onChange={(event) => edit({ cashCountEuro: event.target.value })} />
            </Field>
          ) : null}
        </SettingBlock>
      </Card>

      <Card title="Sicherheit" description="Schützt euch davor, dass sich jemand allein selbst kontrolliert.">
        <SettingBlock
          title="Soll eine zweite Person Belege freigeben?"
          effect="Wer einen Beleg hochlädt oder die Buchung angelegt hat, gibt ihn nicht selbst frei. Das macht eine andere Person mit Prüfrecht. Gibt es keine zweite, darf die Person ihn trotzdem freigeben, damit nichts blockiert."
          who="alle mit Prüfrecht (Administratoren und Prüfer)"
          recommended={form.fourEyes === RECOMMENDED_CONTROLS.fourEyes}
          example={form.fourEyes
            ? "Beispiel: Mia lädt den Beleg für die Pizza hoch. Freigeben muss ihn Jonas, nicht Mia."
            : "Beispiel: Mia lädt den Beleg für die Pizza hoch und gibt ihn gleich selbst frei. Niemand sonst schaut drauf."}
        >
          <Switch label="Ja, eine zweite Person gibt Belege frei" checked={form.fourEyes} disabled={locked} onChange={(value) => edit({ fourEyes: value })} />
        </SettingBlock>
      </Card>

      {changes.length ? (
        <Card title="Das ändert sich, wenn du speicherst">
          <ul className="settings-changes">
            {changes.map((change) => (
              <li key={change.key} data-loosens={change.loosens}>
                <b>{change.title}</b>
                <span>{change.text}</span>
                {change.consequence ? <span className="settings-change-consequence">{change.consequence}</span> : null}
              </li>
            ))}
          </ul>
          {loosening ? (
            <Alert tone="warning" icon={<AlertTriangle aria-hidden="true" />}>
              <label className="settings-confirm">
                <input type="checkbox" checked={understood} onChange={(event) => setUnderstood(event.target.checked)} />
                <span>Ich habe gelesen, was sich ändert, und möchte die Regeln lockern.</span>
              </label>
            </Alert>
          ) : null}
        </Card>
      ) : null}

      <div className="ui-form-actions">
        <span className="ui-card-foot-hint" role="status" aria-live="polite">
          {status || (showErrors && hasErrors ? "Bitte korrigiere die markierten Felder." : dirty ? "Du hast Änderungen, die noch nicht gespeichert sind." : "")}
        </span>
        {dirty ? (
          <Button variant="secondary" disabled={saving} onClick={() => { setForm(saved); setShowErrors(false); setUnderstood(false); setStatus(""); }}>
            Änderungen verwerfen
          </Button>
        ) : null}
        <Button type="submit" variant="primary" disabled={saving || !dirty || (loosening && !understood)} aria-busy={saving}>
          {saving ? "Wird gespeichert …" : "Regeln speichern"}
        </Button>
      </div>
    </form>
  );
}

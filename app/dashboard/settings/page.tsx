"use client";

import { useEffect, useState } from "react";
import { Alert, Page } from "@/components/kit";
import { LoadingStatus } from "@/components/ui/loading-state";
import { getCommitteeSettingsForCurrentOrganization } from "@/features/finance/actions/queries";
import { updateCommitteeSettings } from "@/features/settings/actions/settings";
import { EMPTY_CLASS_FORM, sameClassForm, type ClassForm, type NotificationChoices } from "@/features/settings/class-form";
import { useAccess } from "@/components/auth/AccessProvider";
import { FinanceControlsCard } from "@/components/finance/controls/FinanceControlsCard";
import { SaveBar, SettingGroup, SettingRow, SettingSwitch, SettingValue } from "@/components/finance/controls/SettingsUi";

const NOTIFICATIONS = [
  { key: "receipts", label: "Neue Belege", description: "Wenn ein Beleg hochgeladen wird." },
  { key: "payments", label: "Fehlende Zahlungen", description: "Wenn jemand noch nicht bezahlt hat." },
  { key: "goals", label: "Ziel-Fortschritt", description: "Wenn ihr einem Sparziel näher kommt." },
] as const satisfies ReadonlyArray<{ key: keyof NotificationChoices; label: string; description: string }>;

const CLASS_FORM_ID = "class-settings-form";

export default function SettingsPage() {
  const { can } = useAccess();
  /* Saving the class details is an admin action; everyone else reads them. */
  const editable = can("manageMemberships");
  // Empty until loaded or typed, so a save can never store an invented school or year.
  const [form, setForm] = useState<ClassForm>(EMPTY_CLASS_FORM);
  const [saved, setSaved] = useState<ClassForm>(EMPTY_CLASS_FORM);
  const [statusMessage, setStatusMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  /* Where the save bars are drawn, so two bars stack instead of covering each other. */
  const [barSlot, setBarSlot] = useState<HTMLElement | null>(null);

  useEffect(() => {
    let active = true;
    getCommitteeSettingsForCurrentOrganization()
      .then((result) => {
        if (!active) return;
        if (!result.ok) {
          setLoadError("Die Einstellungen konnten nicht geladen werden. Lade die Seite neu oder versuche es gleich noch einmal.");
          return;
        }
        // A workspace without a settings row yet keeps the defaults; that is not an error.
        if (!result.data) return;
        const stored = result.data.notifications;
        const loaded: ClassForm = {
          school: result.data.school_name,
          graduationYear: String(result.data.graduation_year),
          notifications: {
            receipts: stored && typeof stored.receipts === "boolean" ? stored.receipts : EMPTY_CLASS_FORM.notifications.receipts,
            payments: stored && typeof stored.payments === "boolean" ? stored.payments : EMPTY_CLASS_FORM.notifications.payments,
            goals: stored && typeof stored.goals === "boolean" ? stored.goals : EMPTY_CLASS_FORM.notifications.goals,
          },
        };
        setForm(loaded);
        setSaved(loaded);
      })
      .catch(() => {
        if (active) setLoadError("Die Einstellungen konnten nicht geladen werden. Lade die Seite neu oder versuche es gleich noch einmal.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const dirty = !sameClassForm(form, saved);

  /* The "Gespeichert" message goes away by itself. An error stays while the changes are still open. */
  useEffect(() => {
    if (!statusMessage || dirty) return;
    const timer = window.setTimeout(() => setStatusMessage(""), 5000);
    return () => window.clearTimeout(timer);
  }, [statusMessage, dirty]);

  function edit(patch: Partial<ClassForm>) {
    setForm((current) => ({ ...current, ...patch }));
    setStatusMessage("");
  }

  async function saveSettings() {
    if (saving || !editable) return;
    const year = Number(form.graduationYear.trim());
    if (!Number.isInteger(year) || year < 2000 || year > 2200) {
      setStatusMessage("Bitte gib ein Abiturjahr zwischen 2000 und 2200 ein, zum Beispiel 2028.");
      return;
    }
    setSaving(true);
    try {
      const result = await updateCommitteeSettings({ schoolName: form.school, graduationYear: year, notifications: form.notifications });
      if (result.ok) setSaved(form);
      setStatusMessage(result.ok ? "Gespeichert." : "Das Speichern hat nicht geklappt. Versuche es gleich noch einmal.");
    } catch {
      setStatusMessage("Das Speichern hat nicht geklappt. Prüfe deine Verbindung und versuche es noch einmal.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Page
      title="Einstellungen"
      description="Regeln für euer Geld und Angaben zur Klasse."
      width="narrow"
      aria-busy={loading}
    >
      <LoadingStatus loading={loading} label="Einstellungen werden geladen…" />
      {loadError ? <Alert tone="danger">{loadError}</Alert> : null}

      {can("viewOperationalTransactions") ? <FinanceControlsCard barSlot={barSlot} /> : null}

      {editable ? (
        <form
          id={CLASS_FORM_ID}
          className="ui-stack"
          onSubmit={(event) => {
            event.preventDefault();
            void saveSettings();
          }}
        >
          <SettingGroup title="Eure Klasse">
            <SettingRow label="Wie heißt eure Schule?" labelFor="class-school" hint="Steht in euren Berichten.">
              <input id="class-school" className="ui-input ui-input-on-card set-text-input" name="school" autoComplete="organization" maxLength={60} placeholder="Gymnasium am Park" value={form.school} disabled={loading} onChange={(event) => edit({ school: event.target.value })} />
            </SettingRow>
            <SettingRow label="Euer Abiturjahr" labelFor="class-year" hint="Vier Ziffern, zum Beispiel 2028.">
              <input id="class-year" className="ui-input ui-input-on-card set-year-input" name="graduationYear" inputMode="numeric" autoComplete="off" maxLength={4} placeholder="2028" value={form.graduationYear} disabled={loading} onChange={(event) => edit({ graduationYear: event.target.value })} />
            </SettingRow>
          </SettingGroup>

          <SettingGroup title="Benachrichtigungen" description="Noch verschickt Abi Vault nichts. Deine Wahl wird gespeichert.">
            {NOTIFICATIONS.map((item) => (
              <SettingRow key={item.key} label={item.label} labelFor={`notify-${item.key}`} inline hint={item.description}>
                <SettingSwitch id={`notify-${item.key}`} label={item.label} checked={form.notifications[item.key]} disabled={loading} onChange={(value) => edit({ notifications: { ...form.notifications, [item.key]: value } })} />
              </SettingRow>
            ))}
          </SettingGroup>

          <SaveBar
            slot={barSlot}
            open={dirty || Boolean(statusMessage)}
            label="Klassenangaben speichern"
            form={CLASS_FORM_ID}
            saving={saving}
            saveDisabled={loading || Boolean(loadError)}
            onDiscard={dirty ? () => { setForm(saved); setStatusMessage(""); } : undefined}
          >
            <p className="set-bar-text" role="status">
              {statusMessage || "Du hast Änderungen an den Klassenangaben, die noch nicht gespeichert sind."}
            </p>
          </SaveBar>
        </form>
      ) : (
        <SettingGroup title="Eure Klasse">
          <SettingRow label="Schule" hint="Nur Administratoren können das ändern."><SettingValue>{loading ? "…" : saved.school || "Nicht eingetragen"}</SettingValue></SettingRow>
          <SettingRow label="Abiturjahr"><SettingValue>{loading ? "…" : saved.graduationYear || "Nicht eingetragen"}</SettingValue></SettingRow>
        </SettingGroup>
      )}

      <div ref={setBarSlot} className="set-bars" />
    </Page>
  );
}

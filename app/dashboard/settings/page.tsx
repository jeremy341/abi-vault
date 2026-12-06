"use client";

import { useEffect, useState } from "react";
import { Alert, Button, Card, Facts, Field, Page } from "@/components/kit";
import { LoadingStatus } from "@/components/ui/loading-state";
import { getCommitteeSettingsForCurrentOrganization } from "@/features/finance/actions/queries";
import { updateCommitteeSettings } from "@/features/settings/actions/settings";
import { useAccess } from "@/components/auth/AccessProvider";
import { FinanceControlsCard } from "@/components/finance/controls/FinanceControlsCard";

type Notifications = { receipts: boolean; payments: boolean; goals: boolean };

const NOTIFICATIONS = [
  { key: "receipts", label: "Neue Belege", description: "Uploads und offene Prüfungen" },
  { key: "payments", label: "Fehlende Zahlungen", description: "Offene Bargeld- oder Kontozahlungen" },
  { key: "goals", label: "Ziel-Fortschritt", description: "Wichtige Fortschrittsmarken" },
] as const;

export default function SettingsPage() {
  const { can } = useAccess();
  /* Saving the class details is an admin action; everyone else reads them. */
  const editable = can("manageMemberships");
  // Empty until loaded or typed, so a save can never store an invented school or year.
  const [graduationYear, setGraduationYear] = useState("");
  const [school, setSchool] = useState("");
  /* Nothing sends notifications yet. The choices are still stored, so the switches stay and save. */
  const [notifications, setNotifications] = useState<Notifications>({ receipts: true, payments: true, goals: false });
  const [statusMessage, setStatusMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    getCommitteeSettingsForCurrentOrganization()
      .then((result) => {
        if (!active) return;
        if (!result.ok) {
          setLoadError("Die Einstellungen konnten nicht geladen werden.");
          return;
        }
        // A workspace without a settings row yet keeps the defaults; that is not an error.
        if (!result.data) return;
        setSchool(result.data.school_name);
        setGraduationYear(String(result.data.graduation_year));
        const stored = result.data.notifications;
        if (stored && typeof stored === "object") {
          setNotifications((current) => ({
            receipts: typeof stored.receipts === "boolean" ? stored.receipts : current.receipts,
            payments: typeof stored.payments === "boolean" ? stored.payments : current.payments,
            goals: typeof stored.goals === "boolean" ? stored.goals : current.goals,
          }));
        }
      })
      .catch(() => {
        if (active) setLoadError("Die Einstellungen konnten nicht geladen werden.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function saveSettings() {
    if (saving || !editable) return;
    const year = Number(graduationYear.trim());
    if (!Number.isInteger(year) || year < 2000 || year > 2200) {
      setStatusMessage("Bitte ein Abiturjahr zwischen 2000 und 2200 eingeben.");
      return;
    }
    setSaving(true);
    try {
      const result = await updateCommitteeSettings({ schoolName: school, graduationYear: year, notifications });
      setStatusMessage(result.ok ? "Änderungen gespeichert." : "Änderungen konnten nicht gespeichert werden.");
    } catch {
      setStatusMessage("Änderungen konnten nicht gespeichert werden.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Page title="Einstellungen" width="narrow" aria-busy={loading}>
      <LoadingStatus loading={loading} label="Einstellungen werden geladen…" />
      {loadError ? <Alert tone="danger">{loadError}</Alert> : null}

      {editable ? (
        <form
          className="ui-stack"
          onSubmit={(event) => {
            event.preventDefault();
            void saveSettings();
          }}
        >
          <Card title="Klasse" description="Schule und Jahrgang dieses Arbeitsbereichs.">
            <div className="ui-field-grid admin-class-fields">
              <Field label="Schule">
                <input className="ui-input ui-input-on-card" name="school" autoComplete="organization" maxLength={60} value={school} disabled={loading} onChange={(event) => { setSchool(event.target.value); setStatusMessage(""); }} />
              </Field>
              <Field label="Abiturjahr">
                <input className="ui-input ui-input-on-card" name="graduationYear" inputMode="numeric" autoComplete="off" maxLength={4} value={graduationYear} disabled={loading} onChange={(event) => { setGraduationYear(event.target.value); setStatusMessage(""); }} />
              </Field>
            </div>
          </Card>

          <Card
            title="Benachrichtigungen"
            description="Die Auswahl wird gespeichert. Abi Vault verschickt noch keine Benachrichtigungen."
          >
            <div className="ui-settings">
              {NOTIFICATIONS.map((item) => (
                <label className="ui-setting" key={item.key}>
                  <span className="ui-role">
                    <b>{item.label}</b>
                    <span className="ui-muted">{item.description}</span>
                  </span>
                  <input
                    type="checkbox"
                    role="switch"
                    className="ui-switch"
                    checked={notifications[item.key]}
                    disabled={loading}
                    onChange={() => { setNotifications((current) => ({ ...current, [item.key]: !current[item.key] })); setStatusMessage(""); }}
                  />
                </label>
              ))}
            </div>
          </Card>

          <div className="ui-form-actions">
            <span className="ui-card-foot-hint" role="status" aria-live="polite">{statusMessage}</span>
            <Button type="submit" variant="primary" disabled={loading || saving || Boolean(loadError)} aria-busy={saving}>
              {saving ? "Wird gespeichert …" : "Änderungen speichern"}
            </Button>
          </div>
        </form>
      ) : (
        <Card title="Klasse" description="Nur Administratoren ändern diese Angaben.">
          <Facts items={[
            { label: "Schule", value: loading ? "…" : school || "Nicht eingetragen" },
            { label: "Abiturjahr", value: loading ? "…" : graduationYear || "Nicht eingetragen" },
          ]} />
        </Card>
      )}

      {can("viewOperationalTransactions") ? <FinanceControlsCard /> : null}
    </Page>
  );
}

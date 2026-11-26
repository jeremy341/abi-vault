"use client";

import { ChevronRight, Download, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { Alert, Button, Card, Facts, Field, List, Page, Row, Tile } from "@/components/kit";
import { LoadingStatus } from "@/components/ui/loading-state";
import { getCommitteeSettingsForCurrentOrganization } from "@/features/finance/actions/queries";
import { updateCommitteeSettings } from "@/features/settings/actions/settings";

const NOTIFICATIONS = [
  { key: "receipts", label: "Neue Belege", description: "Uploads und offene Prüfungen" },
  { key: "payments", label: "Fehlende Zahlungen", description: "Offene Bargeld- oder Kontozahlungen" },
  { key: "goals", label: "Ziel-Fortschritt", description: "Wichtige Fortschrittsmarken" },
] as const;

export default function SettingsPage() {
  const [workspaceName, setWorkspaceName] = useState("Abi 2026");
  const [school, setSchool] = useState("Musterschule Berlin");
  const [notifications, setNotifications] = useState({
    receipts: true,
    payments: true,
    goals: false,
  });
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
        setWorkspaceName(`Abi ${result.data.graduation_year}`);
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
    if (saving) return;
    setSaving(true);
    try {
      const result = await updateCommitteeSettings({
        schoolName: school,
        graduationYear: Number(workspaceName.replace(/\D/g, "")) || 2026,
        notifications,
      });
      setStatusMessage(result.ok ? "Änderungen gespeichert." : "Änderungen konnten nicht gespeichert werden.");
    } catch {
      setStatusMessage("Änderungen konnten nicht gespeichert werden.");
    } finally {
      setSaving(false);
    }
  }

  function toggleNotification(key: keyof typeof notifications) {
    setNotifications((current) => ({ ...current, [key]: !current[key] }));
    setStatusMessage("");
  }

  const graduationYear = Number(workspaceName.replace(/\D/g, "")) || 2026;

  return (
    <Page title="Einstellungen" eyebrow={workspaceName} width="narrow" aria-busy={loading}>
      <LoadingStatus loading={loading} label="Einstellungen werden geladen…" />
      {loadError ? <Alert tone="danger">{loadError}</Alert> : null}

      <form
        className="ui-stack"
        onSubmit={(event) => {
          event.preventDefault();
          void saveSettings();
        }}
      >
        <Card title="Arbeitsbereich">
          <div className="ui-field-grid">
            <Field label="Name des Arbeitsbereichs">
              <input className="ui-input ui-input-on-card" name="workspaceName" autoComplete="off" maxLength={40} value={workspaceName} disabled={loading} onChange={(event) => { setWorkspaceName(event.target.value); setStatusMessage(""); }} />
            </Field>
            <Field label="Schule">
              <input className="ui-input ui-input-on-card" name="school" autoComplete="organization" maxLength={60} value={school} disabled={loading} onChange={(event) => { setSchool(event.target.value); setStatusMessage(""); }} />
            </Field>
          </div>
          <Facts items={[{ label: "Abiturjahr", value: graduationYear }, { label: "Währung", value: "Euro (EUR)" }]} />
        </Card>

        <Card
          title="Benachrichtigungen"
          description="Die Auswahl wird gespeichert. Abi Vault verschickt noch keine Benachrichtigungen."
          footer={
            <>
              <span className="ui-card-foot-hint" role="status" aria-live="polite">{statusMessage}</span>
              <Button type="submit" variant="primary" disabled={loading || saving || Boolean(loadError)} aria-busy={saving}>
                {saving ? "Wird gespeichert …" : "Änderungen speichern"}
              </Button>
            </>
          }
        >
          <div className="ui-settings">
            {NOTIFICATIONS.map((item) => (
              <label className="ui-setting" key={item.key}>
                <span className="ui-role">
                  <b>{item.label}</b>
                  <span className="ui-muted">{item.description}</span>
                </span>
                <input type="checkbox" role="switch" className="ui-switch" checked={notifications[item.key]} disabled={loading} onChange={() => toggleNotification(item.key)} />
              </label>
            ))}
          </div>
        </Card>
      </form>

      <Card flush clip>
        <List>
          <Row href="/dashboard/people" leading={<Tile><Users /></Tile>} title="Rollen und Mitglieder" subtitle="Wer Finanzdaten bearbeiten oder ansehen darf" trailing={<ChevronRight aria-hidden="true" width={18} />} />
          <Row href="/dashboard/reports#export" leading={<Tile><Download /></Tile>} title="Daten exportieren" subtitle="Transaktionen und Prüfprotokoll als Datei" trailing={<ChevronRight aria-hidden="true" width={18} />} />
        </List>
      </Card>
    </Page>
  );
}

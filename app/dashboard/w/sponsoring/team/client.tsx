"use client";

import { Trash2, UserPlus } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Alert, Badge, Button, Card, EmptyState, Facts, Field, FormError, List, ModalBody, ModalCancel, ModalFooter, ModalHeader, Page, Row, Section, Select, SkeletonRows } from "@/components/kit";
import { Dialog } from "@/components/ui/dialog";
import { getSponsoringTeam, removeSponsoringMember, setSponsoringMember, type SponsorTeamMember } from "@/features/sponsoring/actions/sponsoring";
import { WORKSPACE_ROLES, WORKSPACE_ROLE_LABELS, type WorkspaceRole } from "@/features/workspaces/registry";
import type { SponsoringTeamData } from "@/features/sponsoring/types";

type Team = SponsoringTeamData;

const MESSAGES: Record<string, string> = {
  FORBIDDEN: "Dafür fehlt dir die Berechtigung.",
  SELF_CHANGE_NOT_ALLOWED: "Du kannst deine eigene Rolle nicht ändern.",
  MEMBERSHIP_NOT_FOUND: "Diese Person gehört nicht (mehr) zur Klasse.",
};

const roleOptions = WORKSPACE_ROLES.map((value) => ({ value, label: WORKSPACE_ROLE_LABELS[value].name }));

export default function SponsoringTeamPage({ initialData }: { initialData: SponsoringTeamData | null }) {
  const [data, setData] = useState<Team | null>(initialData);
  const [error, setError] = useState(initialData ? "" : "Das Team konnte nicht geladen werden.");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [newId, setNewId] = useState("");
  const [newRole, setNewRole] = useState<WorkspaceRole>("member");
  const [removeTarget, setRemoveTarget] = useState<SponsorTeamMember | null>(null);
  const [removeError, setRemoveError] = useState("");

  const [round, setRound] = useState(0);
  const load = useCallback(() => {
    setLoading(true);
    setRound((value) => value + 1);
  }, []);

  useEffect(() => {
    if (round === 0) return;
    let active = true;
    getSponsoringTeam()
      .then((result) => {
        if (!active) return;
        if (!result.ok) { setError("Das Team konnte nicht geladen werden."); return; }
        setData({ team: result.team, candidates: result.candidates, canManage: result.canManage });
        setError("");
      })
      .catch(() => { if (active) setError("Das Team konnte nicht geladen werden."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [round]);

  async function run(action: () => Promise<{ ok: boolean; error?: string }>, done: string, reportError = setError): Promise<boolean> {
    if (busy) return false;
    setBusy(true);
    setNotice("");
    setError("");
    reportError("");
    const result = await action().catch(() => ({ ok: false as const, error: "" }));
    setBusy(false);
    if (!result.ok) {
      reportError(MESSAGES[result.error ?? ""] ?? "Die Änderung konnte nicht gespeichert werden.");
      return false;
    }
    setNotice(done);
    load();
    return true;
  }

  async function confirmRemoval() {
    if (!removeTarget) return;
    const member = removeTarget;
    const removed = await run(() => removeSponsoringMember(member.id), `${member.name} wurde entfernt.`, setRemoveError);
    if (removed) {
      setRemoveTarget(null);
      setRemoveError("");
    }
  }

  return (
    <Page className="sponsor-team-page" title="Team" eyebrow="Sponsoring" description="Hier seht ihr, wer im Sponsoring-Team mitarbeitet und was jede Person hier tun darf." aria-busy={loading}>
      {error ? <Alert tone="danger" action={<Button size="sm" onClick={load}>Erneut laden</Button>}>{error}</Alert> : null}
      {notice ? <Alert>{notice}</Alert> : null}

      {loading && !data ? (
        <Card flush><SkeletonRows rows={4} label="Team wird geladen…" /></Card>
      ) : data ? (
        <>
          <Section title="Mitglieder" count={data.team.length}>
            <Card flush clip>
              <List>
                {data.team.map((member) => (
                  <Row
                    key={member.id}
                    className="sponsor-team-row"
                    title={member.isSelf ? `${member.name} (du)` : member.name}
                    subtitle={member.viaAdmin ? "Klassenadmin · automatisch Leitung in allen Arbeitsbereichen" : member.email}
                    trailing={
                      data.canManage && !member.viaAdmin && !member.isSelf ? (
                        <Select
                          aria-label={`Rolle von ${member.name}`}
                          value={member.role}
                          onChange={(role) => { void run(() => setSponsoringMember({ clerkUserId: member.id, role }), `${member.name} ist jetzt ${WORKSPACE_ROLE_LABELS[role].name}.`); }}
                          options={roleOptions}
                          disabled={busy}
                        />
                      ) : (
                        <Badge>{WORKSPACE_ROLE_LABELS[member.role].name}</Badge>
                      )
                    }
                    actions={data.canManage && !member.viaAdmin && !member.isSelf ? (
                      <Button size="sm" variant="ghost" iconOnly disabled={busy} aria-label={`${member.name} aus dem Sponsoring-Team entfernen`} onClick={() => { setRemoveTarget(member); setRemoveError(""); }}>
                        <Trash2 aria-hidden="true" />
                      </Button>
                    ) : undefined}
                  />
                ))}
              </List>
            </Card>
          </Section>

          {data.canManage ? (
            <Section title="Person hinzufügen">
              <Card>
                {data.candidates.length ? (
                  <div className="ui-form">
                    <div className="ui-field-grid">
                      <Field label="Person"><Select value={newId} onChange={setNewId} placeholder="Person wählen" options={data.candidates.map((item) => ({ value: item.id, label: item.name }))} /></Field>
                      <Field label="Rolle"><Select value={newRole} onChange={setNewRole} options={roleOptions} /></Field>
                    </div>
                    <div>
                      <Button variant="primary" disabled={!newId || busy} onClick={() => { void run(async () => { const result = await setSponsoringMember({ clerkUserId: newId, role: newRole }); if (result.ok) setNewId(""); return result; }, "Die Person wurde hinzugefügt."); }}>
                        <UserPlus aria-hidden="true" /> Hinzufügen
                      </Button>
                    </div>
                  </div>
                ) : (
                  <EmptyState size="sm" title="Alle sind schon dabei" description="Bitte lass neue Personen zuerst von einem Klassenadmin über Finanzen › Personen in die Klasse einladen." />
                )}
              </Card>
            </Section>
          ) : null}

          <Section title="Rollen">
            <Card>
              <Facts stacked items={WORKSPACE_ROLES.map((role) => ({ label: WORKSPACE_ROLE_LABELS[role].name, value: WORKSPACE_ROLE_LABELS[role].detail }))} />
            </Card>
          </Section>
        </>
      ) : null}
      {removeTarget ? (
        <Dialog
          dialogClassName="sponsor-dialog"
          label={`Mitglied ${removeTarget.name} entfernen`}
          size="sm"
          onClose={() => {
            if (!busy) {
              setRemoveTarget(null);
              setRemoveError("");
            }
          }}
        >
          <ModalHeader title="Person entfernen" description={removeTarget.name} closeDisabled={busy} />
          <ModalBody>
            <p>Wenn du fortfährst, kann {removeTarget.name} nicht mehr auf die Sponsoring-Daten zugreifen.</p>
            <FormError message={removeError} />
          </ModalBody>
          <ModalFooter>
            <ModalCancel disabled={busy} />
            <Button variant="danger" disabled={busy} aria-busy={busy} onClick={() => { void confirmRemoval(); }}>
              {busy ? "Wird entfernt …" : "Person entfernen"}
            </Button>
          </ModalFooter>
        </Dialog>
      ) : null}
    </Page>
  );
}

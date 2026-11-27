"use client";

import { Trash2, UserPlus } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Alert, Badge, Button, Card, EmptyState, Facts, Field, List, Page, Row, Section, Select, SkeletonRows } from "@/components/kit";
import { getSponsoringTeam, removeSponsoringMember, setSponsoringMember, type SponsorTeamMember } from "@/features/sponsoring/actions/sponsoring";
import { WORKSPACE_ROLES, WORKSPACE_ROLE_LABELS, type WorkspaceRole } from "@/features/workspaces/registry";

type Team = { team: SponsorTeamMember[]; candidates: { id: string; name: string; email: string }[]; canManage: boolean };

const MESSAGES: Record<string, string> = {
  FORBIDDEN: "Dafür fehlt dir die Berechtigung.",
  SELF_CHANGE_NOT_ALLOWED: "Du kannst deine eigene Rolle nicht ändern.",
  MEMBERSHIP_NOT_FOUND: "Diese Person gehört nicht (mehr) zur Klasse.",
};

const roleOptions = WORKSPACE_ROLES.map((value) => ({ value, label: WORKSPACE_ROLE_LABELS[value].name }));

export default function SponsoringTeamPage() {
  const [data, setData] = useState<Team | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [newId, setNewId] = useState("");
  const [newRole, setNewRole] = useState<WorkspaceRole>("member");

  const [round, setRound] = useState(0);
  const load = useCallback(() => setRound((value) => value + 1), []);

  useEffect(() => {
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

  async function run(action: () => Promise<{ ok: boolean; error?: string }>, done: string) {
    if (busy) return;
    setBusy(true);
    setNotice("");
    const result = await action().catch(() => ({ ok: false as const, error: "" }));
    setBusy(false);
    if (!result.ok) { setError(MESSAGES[result.error ?? ""] ?? "Die Änderung konnte nicht gespeichert werden."); return; }
    setError("");
    setNotice(done);
    load();
  }

  return (
    <Page title="Team" eyebrow="Sponsoring" description="Wer im Sponsoring mitarbeitet und was jede Person darf. Admins der Klasse leiten jeden Bereich." aria-busy={loading}>
      {error ? <Alert tone="danger">{error}</Alert> : null}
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
                    title={member.isSelf ? `${member.name} (du)` : member.name}
                    subtitle={member.viaAdmin ? "Admin der Klasse, leitet jeden Bereich" : member.email}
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
                      <Button size="sm" variant="ghost" iconOnly disabled={busy} aria-label={`${member.name} entfernen`} onClick={() => { void run(() => removeSponsoringMember(member.id), `${member.name} wurde entfernt.`); }}>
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
                  <EmptyState size="sm" title="Alle sind schon dabei" description="Neue Personen laden Admins zuerst in die Klasse ein (Finanzen › Personen)." />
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
    </Page>
  );
}

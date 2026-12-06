"use client";

import { Activity, Copy, Plus, Search, Share2, ShieldCheck, Trash2, UserMinus, MoreVertical } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Badge, Button, Card, EmptyState, Field, List, ModalBody, ModalCancel, ModalFooter, ModalHeader, Page, Row, Status, Tabs, Tile } from "@/components/kit";
import { MemberDialog } from "@/components/admin/MemberDialog";
import { activeRestriction, activityLine, restrictionLabel } from "@/components/admin/format";
import { Dialog } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { LoadingCollection, LoadingStatus } from "@/components/ui/loading-state";
import { useAccess } from "@/components/auth/AccessProvider";
import { getAdminMembers, type AdminMember } from "@/features/admin/actions/admin";
import { listAuditorAssignments, setFinanceAuditor } from "@/features/audit/actions";
import { listMembersForCurrentOrganization } from "@/features/finance/actions/queries";
import { createRoleInviteLink, revokeRoleInviteLink } from "@/features/people/actions/invite-links";
import { removeMember, updateMemberRole } from "@/features/people/actions/memberships";

type Person = {
  id: number | string;
  name: string;
  role: string;
  classRole: "admin" | "supervisor" | "student";
  auditor: boolean;
  access: string;
  status: "Aktiv" | "Einladung offen" | "Nicht aktiv";
  initials: string;
};

type RoleInviteLink = {
  id: string;
  role: "admin" | "supervisor";
  url: string;
  expiresAt: string;
};

export default function PeoplePage() {
  const { can } = useAccess();
  const canManageAuditors = can("manageAuditors");
  /* Inviting, roles, removal and locks are for admins; supervisors read the list. */
  const canManage = can("manageMemberships");
  const [records, setRecords] = useState<ReadonlyMap<string, AdminMember>>(new Map());
  const [recordsError, setRecordsError] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [auditorTarget, setAuditorTarget] = useState<Person | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [linkRole, setLinkRole] = useState<RoleInviteLink["role"]>("supervisor");
  const [message, setMessage] = useState("");
  const [loadError, setLoadError] = useState("");
  const [auditorError, setAuditorError] = useState("");
  const [removeTarget, setRemoveTarget] = useState<Person | null>(null);
  const [roleTarget, setRoleTarget] = useState<Person | null>(null);
  const [busyPersonId, setBusyPersonId] = useState<number | string | null>(null);
  const [linkSaving, setLinkSaving] = useState<"admin" | "supervisor" | null>(null);
  const [roleLinks, setRoleLinks] = useState<Partial<Record<RoleInviteLink["role"], RoleInviteLink>>>({});
  useEffect(() => {
    let active = true;
    const auditorRequest = canManageAuditors
      ? listAuditorAssignments()
      : Promise.resolve({ ok: true as const, clerkUserIds: [] as string[] });
    Promise.all([listMembersForCurrentOrganization(), auditorRequest])
      .then(([result, auditorResult]) => {
        if (!active) return;
        if (!result.ok) {
          setLoadError("Die Mitglieder konnten nicht geladen werden.");
          return;
        }
        if (canManageAuditors && !auditorResult.ok) setAuditorError("Kassenprüfer-Zuordnungen konnten nicht geladen werden.");
        const auditorIds = new Set(auditorResult.ok ? auditorResult.clerkUserIds : []);
        setPeople(result.items.map((member) => ({
          id: member.id,
          name: member.name,
          role: member.role === "admin" ? "Administrator" : member.role === "supervisor" ? "Supervisor" : "Student",
          classRole: member.role,
          auditor: auditorIds.has(member.id),
          access: member.role === "admin" ? "Vollzugriff" : member.role === "supervisor" ? "Finanzen verwalten" : "Transparenz",
          status: member.status === "active" ? "Aktiv" : member.status === "invited" ? "Einladung offen" : "Nicht aktiv",
          initials: member.name.split(/\s+/).map((part: string) => part[0]).join("").slice(0, 2).toUpperCase(),
        })));
      })
      .catch(() => {
        if (active) setLoadError("Die Mitglieder konnten nicht geladen werden.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [canManageAuditors]);
  const loadRecords = useCallback(async () => {
    if (!canManage) return;
    try {
      const result = await getAdminMembers();
      if (!result.ok) throw new Error("load");
      setRecords(new Map(result.members.map((member) => [member.id, member])));
      setRecordsError("");
    } catch {
      setRecordsError("Aktivität und Sperren konnten nicht geladen werden.");
    }
  }, [canManage]);

  useEffect(() => {
    void Promise.resolve().then(loadRecords);
  }, [loadRecords]);

  const filteredPeople = useMemo(
    () =>
      people.filter((person) =>
        `${person.name} ${person.role} ${person.auditor ? "Kassenprüfer" : ""}`
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
      ),
    [people, query],
  );

  function openInviteModal() {
    setLinkRole("supervisor");
    setMessage("");
    setModalOpen(true);
  }

  function closeModal() {
    setModalOpen(false);
    setMessage("");
  }

  async function cycleRole(personId: number | string) {
    if (busyPersonId !== null || typeof personId !== "string") return;
    const selected = people.find((person) => person.id === personId);
    if (!selected) return;
    const nextRole = selected.role === "Administrator" ? "supervisor" : "admin";
    if (/^[^\s]+$/.test(personId)) {
      setBusyPersonId(personId);
      try {
        if (selected.auditor) {
          const auditorResult = await setFinanceAuditor({ clerkUserId: personId, enabled: false });
          if (!auditorResult.ok) {
            setMessage("Die Kassenprüfer-Zuordnung konnte vor der Rollenänderung nicht entfernt werden.");
            return;
          }
          setPeople((current) => current.map((person) => person.id === personId ? { ...person, auditor: false } : person));
        }
        const result = await updateMemberRole({
          clerkUserId: personId,
          role: nextRole,
          reason: "Rolle über die Mitgliederverwaltung geändert",
        });
        if (!result.ok) {
          setMessage("Die Rolle konnte nicht aktualisiert werden.");
          return;
        }
      } catch {
        setMessage("Die Rolle konnte nicht aktualisiert werden.");
        return;
      } finally {
        setBusyPersonId(null);
      }
    }
    setPeople((current) =>
      current.map((person) => {
        if (person.id !== personId) return person;
        const role = nextRole === "admin" ? "Administrator" : "Supervisor";
        return {
          ...person,
          role,
          classRole: nextRole,
          auditor: false,
          access:
            role === "Administrator"
              ? "Vollzugriff"
              : "Finanzen verwalten",
        };
      }),
    );
    setMessage("Rolle aktualisiert.");
  }

  async function handleRemovePerson(personId: number | string) {
    if (busyPersonId !== null || typeof personId !== "string") return;
    setBusyPersonId(personId);
    try {
      const result = await removeMember({
        clerkUserId: personId,
        reason: "Mitglied über die Mitgliederverwaltung entfernt",
      });
      if (!result.ok) {
        setMessage(
          result.error === "LAST_ADMIN_REQUIRED"
            ? "Der letzte Administrator kann nicht entfernt werden."
            : "Die Person konnte nicht entfernt werden.",
        );
        return;
      }
      setPeople((current) => current.filter((entry) => entry.id !== personId));
      setMessage("Person entfernt.");
    } catch {
      setMessage("Die Person konnte nicht entfernt werden.");
    } finally {
      setBusyPersonId(null);
    }
  }

  async function toggleAuditor(person: Person) {
    if (busyPersonId !== null || !canManageAuditors || typeof person.id !== "string") return;
    if (person.classRole !== "student" || person.status !== "Aktiv") return;
    const enabled = !person.auditor;
    setBusyPersonId(person.id);
    try {
      const result = await setFinanceAuditor({ clerkUserId: person.id, enabled });
      if (!result.ok) {
        setMessage(result.error === "AUDITOR_MUST_NOT_BOOK"
          ? "Nur aktive Mitglieder mit der Rolle Student können Kassenprüfer sein."
          : result.error === "AUDITOR_SELF_APPOINTMENT"
            ? "Du kannst dich nicht selbst zum Kassenprüfer ernennen."
            : "Die Kassenprüfer-Zuordnung konnte nicht geändert werden.");
        return;
      }
      setPeople((current) => current.map((entry) => entry.id === person.id ? { ...entry, auditor: enabled } : entry));
      setMessage(enabled ? `${person.name} ist jetzt Kassenprüfer.` : `${person.name} ist nicht mehr Kassenprüfer.`);
    } catch {
      setMessage("Die Kassenprüfer-Zuordnung konnte nicht geändert werden.");
    } finally {
      setBusyPersonId(null);
    }
  }

  async function generateRoleLink(role: RoleInviteLink["role"]) {
    if (linkSaving) return;
    setLinkSaving(role);
    setMessage("");
    try {
      const result = await createRoleInviteLink({ role });
      if (!result.ok) {
        setMessage("Der Einladungslink konnte nicht erstellt werden.");
        return;
      }
      setRoleLinks((current) => ({ ...current, [role]: result }));
      setMessage(`${role === "admin" ? "Admin" : "Supervisor"}-Link erstellt.`);
    } catch {
      setMessage("Der Einladungslink konnte nicht erstellt werden.");
    } finally {
      setLinkSaving(null);
    }
  }

  async function copyRoleLink(role: RoleInviteLink["role"]) {
    const link = roleLinks[role];
    if (!link) return;
    await navigator.clipboard.writeText(link.url);
    setMessage("Einladungslink kopiert.");
  }

  async function shareRoleLink(role: RoleInviteLink["role"]) {
    const link = roleLinks[role];
    if (!link) return;
    if (navigator.share) {
      await navigator.share({
        title: `Einladungslink: ${role === "admin" ? "Administrator" : "Supervisor"}`,
        text: "Tritt dem Abi-Arbeitsbereich mit diesem rollenspezifischen Link bei.",
        url: link.url,
      });
      return;
    }
    await copyRoleLink(role);
  }

  async function revokeRoleLink(role: RoleInviteLink["role"]) {
    const link = roleLinks[role];
    if (!link || linkSaving) return;
    setLinkSaving(role);
    const result = await revokeRoleInviteLink(link.id);
    if (!result.ok) {
      setMessage("Der Einladungslink konnte nicht widerrufen werden.");
    } else {
      setRoleLinks((current) => ({ ...current, [role]: undefined }));
      setMessage("Einladungslink widerrufen.");
    }
    setLinkSaving(null);
  }

  const link = roleLinks[linkRole];
  const open = openId ? records.get(openId) ?? null : null;
  const auditorMissing = canManageAuditors && !auditorError && !loading
    && !people.some((person) => person.auditor)
    && people.some((person) => person.classRole === "student" && person.status === "Aktiv");

  return (
    <Page
      title="Personen"
      width="narrow"
      aria-busy={loading}
      actions={canManage ? (
        <Button variant="primary" onClick={openInviteModal} disabled={loading}>
          <Plus aria-hidden="true" /> Person einladen
        </Button>
      ) : undefined}
    >
      <LoadingStatus loading={loading} label="Mitglieder werden geladen…" />
      {loadError ? <Alert tone="danger">{loadError}</Alert> : null}
      {auditorError ? <Alert tone="danger">{auditorError}</Alert> : null}
      {recordsError ? <Alert tone="danger">{recordsError}</Alert> : null}
      {message && !modalOpen ? <Alert>{message}</Alert> : null}

      <div className="ui-stack">
        <label className="ui-input-wrap">
          <Search aria-hidden="true" />
          <input
            className="ui-input"
            type="search"
            aria-label="Mitglieder suchen"
            placeholder="Name oder Rolle suchen …"
            value={query}
            disabled={loading}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <Card
          flush
          clip
          footer={auditorMissing ? <span className="ui-card-foot-hint">Noch kein Kassenprüfer. Einsetzen lässt er sich im Menü eines Studenten.</span> : undefined}
        >
          <LoadingCollection loading={loading} knownItemCount={people.length} label="Mitglieder werden geladen…">
            {filteredPeople.length ? (
              <List>
                {filteredPeople.map((person) => {
                  const record = typeof person.id === "string" ? records.get(person.id) : undefined;
                  const restriction = record ? activeRestriction(record) : null;
                  const active = person.status !== "Nicht aktiv";
                  const eligible = person.classRole === "student" && person.status === "Aktiv";
                  return (
                    <Row
                      key={person.id}
                      className="people-row"
                      onClick={record ? () => { setMessage(""); setOpenId(record.id); } : undefined}
                      leading={<Tile>{person.initials}</Tile>}
                      title={record?.isSelf ? `${person.name} (du)` : person.name}
                      subtitle={record ? `${person.role} · ${activityLine(record)}` : `${person.role} · ${person.access}`}
                      trailing={(
                        <>
                          {eligible && person.auditor ? <Badge>Kassenprüfer</Badge> : null}
                          {restriction ? <Status tone={restriction.kind === "banned" ? "danger" : "warning"}>{restrictionLabel(restriction)}</Status>
                            : person.status === "Einladung offen" ? <Status tone="warning">{person.status}</Status>
                              : !active ? <span className="ui-label-muted">Entfernt</span>
                                : null}
                        </>
                      )}
                      actions={canManage && (active || record) ? (
                        <DropdownMenu>
                          <DropdownMenuTrigger
                            render={<button type="button" className="ui-btn" data-variant="ghost" data-size="sm" data-icon="true" aria-label={`${person.name} Optionen`} />}
                          >
                            <MoreVertical aria-hidden="true" />
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            {record ? (
                              <DropdownMenuItem onClick={() => { setMessage(""); setOpenId(record.id); }}>
                                <Activity aria-hidden="true" />
                                {record.isSelf ? "Aktivität ansehen" : "Aktivität und Sperre"}
                              </DropdownMenuItem>
                            ) : null}
                            {canManageAuditors && !auditorError && eligible ? (
                              <DropdownMenuItem disabled={busyPersonId === person.id} onClick={() => { if (person.auditor) void toggleAuditor(person); else setAuditorTarget(person); }}>
                                <ShieldCheck aria-hidden="true" />
                                {person.auditor ? "Kassenprüfer entfernen" : "Als Kassenprüfer einsetzen"}
                              </DropdownMenuItem>
                            ) : null}
                            {active ? (
                              <>
                                <DropdownMenuItem disabled={busyPersonId === person.id} onClick={() => setRoleTarget(person)}>
                                  <ShieldCheck aria-hidden="true" />
                                  {person.classRole === "admin" ? "Zu Supervisor machen" : "Zum Administrator machen"}
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem variant="destructive" disabled={busyPersonId === person.id} onClick={() => setRemoveTarget(person)}>
                                  <UserMinus aria-hidden="true" />
                                  Person entfernen
                                </DropdownMenuItem>
                              </>
                            ) : null}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      ) : undefined}
                    />
                  );
                })}
              </List>
            ) : (
              <EmptyState icon={<Search />} title={loadError ? "Mitglieder nicht geladen" : "Keine Mitglieder gefunden"} />
            )}
          </LoadingCollection>
        </Card>
      </div>

      {open ? (
        <MemberDialog
          key={open.id}
          member={open}
          onClose={() => setOpenId(null)}
          onDone={(done) => { setOpenId(null); setMessage(done); void loadRecords(); }}
        />
      ) : null}

      {auditorTarget ? (
        <Dialog label="Kassenprüfer einsetzen" size="sm" onClose={() => setAuditorTarget(null)}>
          <ModalHeader
            title="Als Kassenprüfer einsetzen?"
            description={`${auditorTarget.name} kann dann die Prüfdaten der Klasse ansehen, aber nichts ändern. Die Rolle Student und die Studentenansicht bleiben.`}
          />
          <ModalFooter>
            <ModalCancel />
            <Button variant="primary" onClick={() => { const target = auditorTarget; setAuditorTarget(null); void toggleAuditor(target); }}>
              Einsetzen
            </Button>
          </ModalFooter>
        </Dialog>
      ) : null}

      {modalOpen ? (
        <Dialog dialogClassName="finance-dialog" label="Einladungslink erstellen" onClose={closeModal}>
          <ModalHeader title="Person einladen" description="Teile einen Link zur Rolle. Eine E-Mail-Adresse brauchst du dafür nicht." />
          <ModalBody className="ui-form">
            <Tabs
              label="Rolle"
              value={linkRole}
              onChange={(value) => { setLinkRole(value); setMessage(""); }}
              items={[
                { value: "supervisor", label: "Supervisor" },
                { value: "admin", label: "Administrator" },
              ]}
            />
            <p className="ui-muted">
              {linkRole === "admin" ? "Vollzugriff auf Arbeitsbereich und Einstellungen." : "Finanzen verwalten und Berichte prüfen."}
            </p>
            {link ? (
              <Field label="Einladungslink" hint={`Läuft ab am ${new Date(link.expiresAt).toLocaleDateString("de-DE")}.`}>
                <input className="ui-input" readOnly value={link.url} onFocus={(event) => event.target.select()} />
              </Field>
            ) : null}
            {message ? <Alert>{message}</Alert> : null}
          </ModalBody>
          <ModalFooter>
            {link ? (
              <>
                <Button variant="danger" data-push="start" onClick={() => { void revokeRoleLink(linkRole); }} disabled={linkSaving !== null}>
                  <Trash2 aria-hidden="true" /> Widerrufen
                </Button>
                <Button onClick={() => { void copyRoleLink(linkRole); }}>
                  <Copy aria-hidden="true" /> Kopieren
                </Button>
                <Button variant="primary" onClick={() => { void shareRoleLink(linkRole); }}>
                  <Share2 aria-hidden="true" /> Teilen
                </Button>
              </>
            ) : (
              <>
                <ModalCancel />
                <Button variant="primary" onClick={() => { void generateRoleLink(linkRole); }} disabled={linkSaving !== null} aria-busy={linkSaving === linkRole}>
                  {linkSaving === linkRole ? "Wird erstellt …" : "Link erstellen"}
                </Button>
              </>
            )}
          </ModalFooter>
        </Dialog>
      ) : null}

      {roleTarget ? (
        <Dialog label="Rolle ändern" size="sm" onClose={() => setRoleTarget(null)}>
          <ModalHeader
            title={roleTarget.role === "Administrator" ? "Zum Supervisor machen?" : "Zum Administrator machen?"}
            description={
              roleTarget.role === "Administrator"
                ? `${roleTarget.name} kann danach Finanzen verwalten, aber nicht mehr den Arbeitsbereich.`
                : `${roleTarget.name} erhält vollen Zugriff auf alle Daten und Einstellungen.`
            }
          />
          <ModalFooter>
            <ModalCancel />
            <Button variant="primary" onClick={() => { const target = roleTarget; setRoleTarget(null); void cycleRole(target.id); }}>
              Rolle ändern
            </Button>
          </ModalFooter>
        </Dialog>
      ) : null}

      {removeTarget ? (
        <Dialog label="Person entfernen" size="sm" onClose={() => setRemoveTarget(null)}>
          <ModalHeader title="Person entfernen?" description={`${removeTarget.name} verliert den Zugriff auf diesen Arbeitsbereich.`} />
          <ModalFooter>
            <ModalCancel />
            <Button variant="danger" onClick={() => { const target = removeTarget; setRemoveTarget(null); void handleRemovePerson(target.id); }}>
              Entfernen
            </Button>
          </ModalFooter>
        </Dialog>
      ) : null}
    </Page>
  );
}

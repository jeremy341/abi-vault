"use client";

import { Activity, Copy, Plus, Search, Share2, ShieldCheck, Trash2, UserMinus, MoreVertical } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Badge, Button, Card, EmptyState, Field, List, ModalBody, ModalCancel, ModalFooter, ModalHeader, Page, Row, SkeletonRows, Status, Tabs, Tile } from "@/components/kit";
import { MemberDialog } from "@/components/admin/MemberDialog";
import { activeRestriction, activitySentence, restrictionLabel, shortDay } from "@/components/admin/format";
import { Dialog } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { LoadingStatus } from "@/components/ui/loading-state";
import { useAccess } from "@/components/auth/AccessProvider";
import { getAdminMembers, type AdminMember } from "@/features/admin/actions/admin";
import { listAuditorAssignments, setFinanceAuditor } from "@/features/audit/actions";
import { listMembersForCurrentOrganization } from "@/features/finance/actions/queries";
import { createRoleInviteLink, listOpenInviteLinks, revokeRoleInviteLink, type OpenInviteLink } from "@/features/people/actions/invite-links";
import { buildInviteMessage, inviteLinkRule } from "@/features/people/invite-message";
import { removeMember, updateMemberRole } from "@/features/people/actions/memberships";
import { ROLE_INFO, ROLE_LABEL, ROLE_ORDER, canDo, joinWords, roleChangeEffect } from "@/features/people/roles";

type Person = {
  id: number | string;
  name: string;
  classRole: "admin" | "supervisor" | "student";
  auditor: boolean;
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
  const [roleTarget, setRoleTarget] = useState<{ person: Person; to: "admin" | "supervisor" } | null>(null);
  const [now, setNow] = useState<Date | null>(null);
  const [openLinks, setOpenLinks] = useState<OpenInviteLink[]>([]);
  const [linksError, setLinksError] = useState(false);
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
          setLoadError("Die Mitglieder konnten nicht geladen werden. Lade die Seite neu.");
          return;
        }
        if (canManageAuditors && !auditorResult.ok) setAuditorError("Wer Kassenprüfer ist, konnte nicht geladen werden. Lade die Seite neu.");
        const auditorIds = new Set(auditorResult.ok ? auditorResult.clerkUserIds : []);
        setPeople(result.items.map((member) => ({
          id: member.id,
          name: member.name,
          classRole: member.role,
          auditor: auditorIds.has(member.id),
          status: member.status === "active" ? "Aktiv" : member.status === "invited" ? "Einladung offen" : "Nicht aktiv",
          initials: member.name.split(/\s+/).map((part: string) => part[0]).join("").slice(0, 2).toUpperCase(),
        })));
      })
      .catch(() => {
        if (active) setLoadError("Die Mitglieder konnten nicht geladen werden. Lade die Seite neu.");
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
      /* The clock is read after the data arrived, never during the first render. */
      setNow(new Date());
      setRecordsError("");
    } catch {
      setRecordsError("Was die Personen zuletzt eingetragen haben, konnte nicht geladen werden. Lade die Seite neu.");
    }
  }, [canManage]);

  useEffect(() => {
    void Promise.resolve().then(loadRecords);
  }, [loadRecords]);

  const filteredPeople = useMemo(
    () =>
      people.filter((person) =>
        `${person.name} ${ROLE_LABEL[person.classRole]} ${person.auditor ? "Kassenprüfer" : ""}`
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

  async function changeRole(personId: number | string, nextRole: "admin" | "supervisor") {
    if (busyPersonId !== null || typeof personId !== "string") return;
    const selected = people.find((person) => person.id === personId);
    if (!selected) return;
    setBusyPersonId(personId);
    try {
      /* A Kassenprüfer must stay an ordinary member, so the job ends first. */
      if (selected.auditor) {
        const auditorResult = await setFinanceAuditor({ clerkUserId: personId, enabled: false });
        if (!auditorResult.ok) {
          setMessage("Die Rolle wurde nicht geändert: Die Aufgabe „Kassenprüfer“ konnte nicht beendet werden. Versuche es gleich noch einmal.");
          return;
        }
        setPeople((current) => current.map((person) => person.id === personId ? { ...person, auditor: false } : person));
      }
      const result = await updateMemberRole({
        clerkUserId: personId,
        role: nextRole,
        reason: "Rolle über die Personenseite geändert",
      });
      if (!result.ok) {
        setMessage(result.error === "LAST_ADMIN_REQUIRED"
          ? "Es muss mindestens ein Admin übrig bleiben. Mach zuerst jemand anderen zum Admin."
          : "Die Rolle konnte nicht geändert werden. Versuche es gleich noch einmal.");
        return;
      }
    } catch {
      setMessage("Die Rolle konnte nicht geändert werden. Versuche es gleich noch einmal.");
      return;
    } finally {
      setBusyPersonId(null);
    }
    setPeople((current) => current.map((person) => (person.id === personId ? { ...person, classRole: nextRole, auditor: false } : person)));
    setMessage(`${selected.name} ist jetzt ${ROLE_LABEL[nextRole]}.`);
  }

  async function handleRemovePerson(personId: number | string) {
    if (busyPersonId !== null || typeof personId !== "string") return;
    setBusyPersonId(personId);
    try {
      const result = await removeMember({
        clerkUserId: personId,
        reason: "Mitglied über die Personenseite entfernt",
      });
      if (!result.ok) {
        setMessage(
          result.error === "LAST_ADMIN_REQUIRED"
            ? "Der letzte Admin kann nicht entfernt werden. Mach zuerst jemand anderen zum Admin."
            : result.error === "SELF_REMOVAL_NOT_ALLOWED"
              ? "Dich selbst kannst du hier nicht entfernen."
              : "Die Person konnte nicht entfernt werden. Versuche es gleich noch einmal.",
        );
        return;
      }
      setPeople((current) => current.filter((entry) => entry.id !== personId));
      setMessage("Die Person wurde entfernt.");
    } catch {
      setMessage("Die Person konnte nicht entfernt werden. Versuche es gleich noch einmal.");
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
          ? "Kassenprüfer können nur aktive Mitglieder sein, die selbst nichts buchen."
          : result.error === "AUDITOR_SELF_APPOINTMENT"
            ? "Du kannst dich nicht selbst zum Kassenprüfer machen."
            : "Das hat nicht geklappt. Versuche es gleich noch einmal.");
        return;
      }
      setPeople((current) => current.map((entry) => entry.id === person.id ? { ...entry, auditor: enabled } : entry));
      setMessage(enabled ? `${person.name} ist jetzt Kassenprüfer.` : `${person.name} ist nicht mehr Kassenprüfer.`);
    } catch {
      setMessage("Das hat nicht geklappt. Versuche es gleich noch einmal.");
    } finally {
      setBusyPersonId(null);
    }
  }

  const loadLinks = useCallback(async () => {
    if (!canManage) return;
    try {
      const result = await listOpenInviteLinks();
      if (!result.ok) throw new Error("load");
      setOpenLinks(result.links);
      setLinksError(false);
    } catch {
      setLinksError(true);
    }
  }, [canManage]);

  useEffect(() => {
    void Promise.resolve().then(loadLinks);
  }, [loadLinks]);

  async function generateRoleLink(role: RoleInviteLink["role"]) {
    if (linkSaving) return;
    setLinkSaving(role);
    setMessage("");
    try {
      const result = await createRoleInviteLink({ role });
      if (!result.ok) {
        setMessage("Die Einladung konnte nicht erstellt werden. Versuche es gleich noch einmal.");
        return;
      }
      setRoleLinks((current) => ({ ...current, [role]: result }));
      void loadLinks();
    } catch {
      setMessage("Die Einladung konnte nicht erstellt werden. Versuche es gleich noch einmal.");
    } finally {
      setLinkSaving(null);
    }
  }

  async function copyText(text: string, done: string) {
    try {
      await navigator.clipboard.writeText(text);
      setMessage(done);
    } catch {
      setMessage("Kopieren hat nicht geklappt. Markiere den Text mit dem Finger oder der Maus und kopiere ihn von Hand.");
    }
  }

  async function shareInvite(role: RoleInviteLink["role"]) {
    const link = roleLinks[role];
    if (!link) return;
    const text = buildInviteMessage(link);
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: "Einladung zu Abi Vault", text });
      } catch {
        /* Closing the share sheet is not an error. */
      }
      return;
    }
    await copyText(text, "Einladungstext kopiert. Jetzt kannst du ihn verschicken.");
  }

  async function revokeLink(id: string, role: RoleInviteLink["role"]) {
    if (linkSaving) return;
    setLinkSaving(role);
    try {
      const result = await revokeRoleInviteLink(id);
      if (!result.ok) {
        setMessage("Die Einladung konnte nicht widerrufen werden. Versuche es gleich noch einmal.");
      } else {
        setRoleLinks((current) => (current[role]?.id === id ? { ...current, [role]: undefined } : current));
        setMessage("Die Einladung ist widerrufen. Der Link funktioniert nicht mehr.");
        void loadLinks();
      }
    } catch {
      setMessage("Die Einladung konnte nicht widerrufen werden. Versuche es gleich noch einmal.");
    }
    setLinkSaving(null);
  }

  const link = roleLinks[linkRole];
  const open = openId ? records.get(openId) ?? null : null;
  const auditorMissing = canManageAuditors && !auditorError && !loading
    && !people.some((person) => person.auditor)
    && people.some((person) => person.classRole === "student" && person.status === "Aktiv");
  const firstName = (person: Person) => person.name.split(/\s+/)[0] || person.name;
  const effect = roleTarget ? roleChangeEffect(roleTarget.person.classRole, roleTarget.to) : null;

  return (
    <Page
      title="Personen"
      description="Wer ist dabei? Hier siehst du alle aus eurer Klasse, was sie dürfen und was sie zuletzt eingetragen haben."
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
            aria-label="Personen suchen"
            placeholder="Name suchen …"
            value={query}
            disabled={loading}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>

        {loading && !people.length ? (
          <Card flush><SkeletonRows rows={4} label="Mitglieder werden geladen…" /></Card>
        ) : !filteredPeople.length ? (
          <Card>
            <EmptyState
              icon={<Search />}
              title={loadError ? "Die Personen konnten nicht geladen werden" : "Niemand gefunden"}
              description={loadError ? "Lade die Seite neu. Wenn es wieder nicht klappt, sag einem Admin Bescheid." : "Prüfe die Schreibweise oder lösche die Suche."}
              size="sm"
            />
          </Card>
        ) : ROLE_ORDER.map((role) => {
          const group = filteredPeople.filter((person) => person.classRole === role);
          if (!group.length) return null;
          return (
            <Card
              key={role}
              title={ROLE_INFO[role].groupTitle}
              count={group.length}
              description={ROLE_INFO[role].summary}
              flush
              clip
              footer={role === "student" && auditorMissing ? <span className="ui-card-foot-hint">Noch kein Kassenprüfer eingesetzt. Das sind Mitglieder, die die Kasse mitprüfen, aber nichts selbst buchen. Du setzt sie im Menü (⋮) neben einem Mitglied ein.</span> : undefined}
            >
              <List>
                {group.map((person) => {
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
                      subtitle={person.status === "Einladung offen"
                        ? "Hat die Einladung noch nicht angenommen"
                        : record && now ? activitySentence(record, now) : undefined}
                      trailing={(
                        <>
                          {eligible && person.auditor ? <Badge>Kassenprüfer</Badge> : null}
                          {restriction ? <Status tone={restriction.kind === "banned" ? "danger" : "warning"}>{restrictionLabel(restriction)}</Status>
                            : person.status === "Einladung offen" ? <Status tone="warning">Eingeladen</Status>
                              : !active ? <span className="ui-label-muted">Entfernt</span>
                                : null}
                        </>
                      )}
                      actions={canManage && (active || record) ? (
                        <DropdownMenu>
                          <DropdownMenuTrigger
                            render={<button type="button" className="ui-btn" data-variant="ghost" data-size="sm" data-icon="true" aria-label={`${person.name}: weitere Möglichkeiten`} />}
                          >
                            <MoreVertical aria-hidden="true" />
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            {record ? (
                              <DropdownMenuItem onClick={() => { setMessage(""); setOpenId(record.id); }}>
                                <Activity aria-hidden="true" />
                                {record.isSelf ? "Ansehen, was ich eingetragen habe" : "Ansehen oder Zugang sperren"}
                              </DropdownMenuItem>
                            ) : null}
                            {canManageAuditors && !auditorError && eligible ? (
                              <DropdownMenuItem disabled={busyPersonId === person.id} onClick={() => { if (person.auditor) void toggleAuditor(person); else setAuditorTarget(person); }}>
                                <ShieldCheck aria-hidden="true" />
                                {person.auditor ? "Nicht mehr Kassenprüfer" : "Als Kassenprüfer einsetzen"}
                              </DropdownMenuItem>
                            ) : null}
                            {active ? (
                              <>
                                {person.classRole !== "supervisor" ? (
                                  <DropdownMenuItem disabled={busyPersonId === person.id} onClick={() => setRoleTarget({ person, to: "supervisor" })}>
                                    <ShieldCheck aria-hidden="true" />
                                    Zum Finanzteam machen
                                  </DropdownMenuItem>
                                ) : null}
                                {person.classRole !== "admin" ? (
                                  <DropdownMenuItem disabled={busyPersonId === person.id} onClick={() => setRoleTarget({ person, to: "admin" })}>
                                    <ShieldCheck aria-hidden="true" />
                                    Zum Admin machen
                                  </DropdownMenuItem>
                                ) : null}
                                <DropdownMenuSeparator />
                                <DropdownMenuItem variant="destructive" disabled={busyPersonId === person.id} onClick={() => setRemoveTarget(person)}>
                                  <UserMinus aria-hidden="true" />
                                  Aus der Klasse entfernen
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
            </Card>
          );
        })}

        {canManage && (openLinks.length || linksError) ? (
          <Card
            title="Offene Einladungen"
            description="Mit diesen Links kann jemand beitreten. Widerrufst du einen Link, funktioniert er sofort nicht mehr. Wer schon beigetreten ist, bleibt dabei."
            flush
            clip
          >
            {linksError ? <Alert tone="danger">Die offenen Einladungen konnten nicht geladen werden. Lade die Seite neu.</Alert> : null}
            <List>
              {openLinks.map((item) => (
                <Row
                  key={item.id}
                  className="ui-row-wrap"
                  title={`Einladung als ${ROLE_LABEL[item.role]}`}
                  subtitle={`Von ${item.createdBy} · gilt bis ${shortDay(item.expiresAt)} · ${item.uses} von ${item.maxUses} ${item.maxUses === 1 ? "Person" : "Personen"} beigetreten`}
                  trailing={
                    <Button size="sm" variant="danger" disabled={linkSaving !== null} aria-label={`Einladung als ${ROLE_LABEL[item.role]} von ${item.createdBy} widerrufen`} onClick={() => { void revokeLink(item.id, item.role); }}>
                      <Trash2 aria-hidden="true" /> Widerrufen
                    </Button>
                  }
                />
              ))}
            </List>
          </Card>
        ) : null}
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
            title={`${firstName(auditorTarget)} als Kassenprüfer einsetzen?`}
            description={`${auditorTarget.name} kann dann alles ansehen, was zur Prüfung der Kasse nötig ist, aber nichts ändern. Als Mitglied dabei bleibt die Person trotzdem. Du kannst das jederzeit wieder zurücknehmen.`}
          />
          <ModalFooter>
            <ModalCancel />
            <Button variant="primary" onClick={() => { const target = auditorTarget; setAuditorTarget(null); void toggleAuditor(target); }}>
              Ja, einsetzen
            </Button>
          </ModalFooter>
        </Dialog>
      ) : null}

      {modalOpen ? (
        <Dialog dialogClassName="finance-dialog" label="Person einladen" onClose={closeModal}>
          <ModalHeader title="Person einladen" description="Du erstellst einen Link und einen fertigen Text. Den schickst du selbst los, zum Beispiel per WhatsApp. Die App verschickt nichts von allein." />
          <ModalBody className="ui-form">
            <Tabs
              label="Was soll die Person können?"
              value={linkRole}
              onChange={(value) => { setLinkRole(value); setMessage(""); }}
              items={[
                { value: "supervisor", label: "Finanzteam" },
                { value: "admin", label: "Admin" },
              ]}
            />
            <p className="ui-muted">
              Die Person darf dann: {joinWords(canDo(linkRole).filter((text) => text !== "Ziele und Summen ansehen"))}. {inviteLinkRule(linkRole)}
            </p>
            {linkRole === "admin" ? <Alert tone="warning">Admins dürfen alles, auch Personen entfernen und Zugänge sperren. Schick diese Einladung nur an Leute, denen du voll vertraust.</Alert> : null}
            {link ? (
              <>
                <Field label="Fertiger Einladungstext" hint="Kopiere den Text oder teile ihn direkt. Er enthält den Link, der Link gilt nur für diese Einladung.">
                  <textarea className="ui-input people-invite-text" readOnly rows={9} value={buildInviteMessage(link)} onFocus={(event) => event.target.select()} />
                </Field>
                <Button size="sm" variant="ghost" onClick={() => { void copyText(link.url, "Link kopiert."); }}>
                  <Copy aria-hidden="true" /> Nur den Link kopieren
                </Button>
              </>
            ) : null}
            {message ? <Alert>{message}</Alert> : null}
          </ModalBody>
          <ModalFooter>
            {link ? (
              <>
                <Button variant="danger" data-push="start" onClick={() => { void revokeLink(link.id, linkRole); }} disabled={linkSaving !== null}>
                  <Trash2 aria-hidden="true" /> Widerrufen
                </Button>
                <Button onClick={() => { void copyText(buildInviteMessage(link), "Einladungstext kopiert. Jetzt kannst du ihn verschicken."); }}>
                  <Copy aria-hidden="true" /> Text kopieren
                </Button>
                <Button variant="primary" onClick={() => { void shareInvite(linkRole); }}>
                  <Share2 aria-hidden="true" /> Teilen
                </Button>
              </>
            ) : (
              <>
                <ModalCancel />
                <Button variant="primary" onClick={() => { void generateRoleLink(linkRole); }} disabled={linkSaving !== null} aria-busy={linkSaving === linkRole}>
                  {linkSaving === linkRole ? "Wird erstellt …" : "Einladung erstellen"}
                </Button>
              </>
            )}
          </ModalFooter>
        </Dialog>
      ) : null}

      {roleTarget && effect ? (
        <Dialog label="Rolle ändern" size="sm" onClose={() => setRoleTarget(null)}>
          <ModalHeader
            title={`${firstName(roleTarget.person)}: Rolle ändern?`}
            description={`Aus ${ROLE_LABEL[roleTarget.person.classRole]} wird ${ROLE_LABEL[roleTarget.to]}.`}
          />
          <ModalBody className="ui-form">
            {effect.gains.length ? (
              <>
                <p className="people-effect-title">{firstName(roleTarget.person)} darf danach neu:</p>
                <ul className="people-effect">{effect.gains.map((text) => <li key={text}>{text}</li>)}</ul>
              </>
            ) : null}
            {effect.loses.length ? (
              <>
                <p className="people-effect-title">{firstName(roleTarget.person)} darf danach nicht mehr:</p>
                <ul className="people-effect">{effect.loses.map((text) => <li key={text}>{text}</li>)}</ul>
              </>
            ) : null}
            {roleTarget.person.auditor ? <p className="ui-muted">Die Aufgabe „Kassenprüfer“ endet dabei.</p> : null}
            <p className="ui-muted">Die Änderung gilt sofort und steht im Änderungsverlauf unter „Sperren und Verlauf“. Danach kannst du die Rolle nur noch zwischen Admin und Finanzteam wechseln.</p>
          </ModalBody>
          <ModalFooter>
            <ModalCancel />
            <Button variant="primary" onClick={() => { const target = roleTarget; setRoleTarget(null); void changeRole(target.person.id, target.to); }}>
              Ja, Rolle ändern
            </Button>
          </ModalFooter>
        </Dialog>
      ) : null}

      {removeTarget ? (
        <Dialog label="Person entfernen" size="sm" onClose={() => setRemoveTarget(null)}>
          <ModalHeader
            title={`${firstName(removeTarget)} aus der Klasse entfernen?`}
            description={`${removeTarget.name} kommt danach nicht mehr in Abi Vault rein. Was die Person schon eingetragen hat, bleibt erhalten. Wenn sie wieder dazu soll, braucht sie eine neue Einladung.`}
          />
          <ModalFooter>
            <ModalCancel />
            <Button variant="danger" onClick={() => { const target = removeTarget; setRemoveTarget(null); void handleRemovePerson(target.id); }}>
              Ja, entfernen
            </Button>
          </ModalFooter>
        </Dialog>
      ) : null}
    </Page>
  );
}

"use client";

import { Ban, Lock, LockOpen } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Alert, Card, EmptyState, Field, List, Page, Row, SearchSelect, SkeletonRows, Status, Tabs, Tile } from "@/components/kit";
import { getAdminMembers, type AdminMember } from "@/features/admin/actions/admin";
import { AdminProtocol } from "./AdminProtocol";
import { MemberDialog } from "./MemberDialog";
import { ROLE_NAMES, activeRestriction, restrictionLabel, shortDay } from "./format";

/** Zugänge: who is shut out and why, and the full log. The member list itself lives under Personen. */
export function AdminDashboard() {
  const [members, setMembers] = useState<AdminMember[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [view, setView] = useState<"access" | "log">("access");
  const [openId, setOpenId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    try {
      const result = await getAdminMembers();
      if (!result.ok) throw new Error("load");
      setMembers(result.members);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  const all = members ?? [];
  const restricted = all.flatMap((member) => {
    const restriction = activeRestriction(member);
    return restriction ? [{ member, restriction }] : [];
  });
  const past = all
    .flatMap((member) => member.restrictions.filter((item) => !item.active).map((item) => ({ member, item })))
    .sort((a, b) => b.item.createdAt.localeCompare(a.item.createdAt));
  const open = all.find((member) => member.id === openId) ?? null;

  function openMember(id: string) {
    setNotice("");
    setOpenId(id);
  }

  return (
    <Page title="Sperren und Verlauf" description="Hier sperrst du Zugänge, zum Beispiel wenn jemand Mist baut oder die Klasse verlässt. Und du siehst, wer was geändert hat." width="narrow" aria-busy={!members && !failed}>
      {failed ? <Alert tone="danger">Die Zugänge konnten nicht geladen werden. Lade die Seite neu. Wenn es wieder nicht klappt, sag einem Admin Bescheid.</Alert> : null}
      {notice ? <Alert tone="success">{notice}</Alert> : null}

      <Tabs
        label="Was möchtest du tun?"
        value={view}
        onChange={setView}
        items={[{ value: "access", label: "Zugang sperren", count: restricted.length || undefined }, { value: "log", label: "Wer hat was geändert?" }]}
      />

      {view === "log" ? (
        <AdminProtocol />
      ) : !members ? (
        failed ? null : <Card flush><SkeletonRows rows={4} label="Wird geladen…" /></Card>
      ) : (
        <>
          <Card title="Zugang sperren" description="Eine gesperrte Person sieht nur noch einen Hinweis mit deinem Grund und kann nichts mehr ansehen oder ändern. Was sie schon eingetragen hat, bleibt erhalten. Du kannst die Sperre jederzeit wieder aufheben.">
            <Field label="Person" hint="Du siehst zuerst, was die Person eingetragen hat. Gesperrt wird erst, wenn du es bestätigst.">
              <SearchSelect
                aria-label="Person"
                value=""
                onChange={(value) => { if (value) openMember(value); }}
                options={all.map((member) => ({
                  value: member.id,
                  label: `${member.name} · ${member.status === "removed" ? "entfernt" : ROLE_NAMES[member.role]}${member.isSelf ? " (du)" : ""}`,
                }))}
                placeholder="Name suchen …"
                emptyText="Niemand gefunden."
              />
            </Field>
          </Card>

          <Card title="Gerade gesperrt" flush clip>
            {restricted.length ? (
              <List>
                {restricted.map(({ member, restriction }) => (
                  <Row
                    key={member.id}
                    className="ui-row-wrap"
                    onClick={() => openMember(member.id)}
                    leading={<Tile>{restriction.kind === "banned" ? <Ban /> : <Lock />}</Tile>}
                    title={member.name}
                    subtitle={`${restriction.reason} · von ${restriction.createdBy} am ${shortDay(restriction.createdAt)}`}
                    trailing={<Status tone={restriction.kind === "banned" ? "danger" : "warning"}>{restrictionLabel(restriction)}</Status>}
                  />
                ))}
              </List>
            ) : (
              <EmptyState size="sm" icon={<LockOpen />} title="Niemand ist gesperrt" description="Alle, die dabei sind, haben gerade Zugang." />
            )}
          </Card>

          {past.length ? (
            <Card title="Früher gesperrt" flush clip>
              <List>
                {past.map(({ member, item }) => (
                  <Row
                    key={item.id}
                    className="ui-row-wrap"
                    onClick={() => openMember(member.id)}
                    title={`${member.name}: ${item.kind === "banned" ? "Dauerhafte Sperre" : "Sperre"} vom ${shortDay(item.createdAt)}`}
                    subtitle={`${item.reason} · ${item.liftedAt ? `aufgehoben von ${item.liftedBy ?? "Unbekannt"}` : "von selbst abgelaufen"}`}
                  />
                ))}
              </List>
            </Card>
          ) : null}
        </>
      )}

      {open ? (
        <MemberDialog
          key={open.id}
          member={open}
          onClose={() => setOpenId(null)}
          onDone={(message) => { setOpenId(null); setNotice(message); void load(); }}
        />
      ) : null}
    </Page>
  );
}

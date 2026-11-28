"use client";

import { Ban, Lock, LockOpen, Search, ShieldCheck } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Button, ButtonLink, Card, DateMark, EmptyState, List, Metric, Metrics, Page, Row, Select, SkeletonRows, Status, Tabs, Tile } from "@/components/kit";
import { getAdminOverview, type AdminAuditEntry, type AdminMember } from "@/features/admin/actions/admin";
import { MemberDialog, restrictionLabel } from "./MemberDialog";

type Overview = { members: AdminMember[]; entries: AdminAuditEntry[]; truncated: boolean };
type MemberFilter = "all" | "restricted" | "admins";

const PAGE = 40;
export const ROLE_NAMES = { admin: "Administrator", supervisor: "Supervisor", student: "Mitglied" } as const;
const when = new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
export const shortDay = (value: string) => new Date(value).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });

const count = (value: number, one: string, many: string) => `${value} ${value === 1 ? one : many}`;
const initials = (name: string) => name.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase();

export function AdminDashboard() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [failed, setFailed] = useState(false);
  const [view, setView] = useState<"members" | "log">("members");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<MemberFilter>("all");
  const [area, setArea] = useState("all");
  const [actor, setActor] = useState("all");
  const [shown, setShown] = useState(PAGE);
  const [openId, setOpenId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    try {
      const result = await getAdminOverview();
      if (!result.ok) throw new Error("load");
      setOverview({ members: result.members, entries: result.entries, truncated: result.truncated });
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  const members = useMemo(() => overview?.members ?? [], [overview]);
  const restrictionOf = (member: AdminMember) => member.restrictions.find((item) => item.active) ?? null;
  const present = members.filter((member) => member.status !== "removed");
  const locked = present.filter((member) => restrictionOf(member)?.kind === "locked").length;
  const banned = members.filter((member) => restrictionOf(member)?.kind === "banned").length;

  const visibleMembers = members.filter((member) => {
    if (filter === "restricted" && !restrictionOf(member)) return false;
    if (filter === "admins" && member.role !== "admin") return false;
    const needle = query.trim().toLowerCase();
    return !needle || `${member.name} ${member.email}`.toLowerCase().includes(needle);
  });

  const entries = useMemo(() => overview?.entries ?? [], [overview]);
  const areas = useMemo(() => [...new Set(entries.map((entry) => entry.area))].sort((a, b) => a.localeCompare(b, "de")), [entries]);
  const actors = useMemo(() => [...new Map(entries.filter((entry) => entry.actorId).map((entry) => [entry.actorId!, entry.actor])).entries()], [entries]);
  const visibleEntries = entries.filter((entry) => (area === "all" || entry.area === area) && (actor === "all" || entry.actorId === actor));
  const open = members.find((member) => member.id === openId) ?? null;

  return (
    <Page
      title="Admin"
      eyebrow="Nur für Administratoren"
      description="Zugänge sperren und sehen, wer was geändert hat."
      aria-busy={!overview && !failed}
      actions={<ButtonLink href="/dashboard/people">Rollen und Einladungen</ButtonLink>}
    >
      {failed ? <Alert tone="danger">Der Admin-Bereich konnte nicht geladen werden. Ist die Datenbank auf dem neuesten Stand?</Alert> : null}
      {notice ? <Alert tone="success">{notice}</Alert> : null}

      {overview ? (
        <Metrics aria-label="Mitglieder">
          <Metric label="Mitglieder" value={present.length} />
          <Metric label="Gesperrt" value={locked} tone={locked ? "warning" : undefined} />
          <Metric label="Gebannt" value={banned} tone={banned ? "danger" : undefined} />
        </Metrics>
      ) : null}

      <Tabs label="Ansicht" value={view} onChange={setView} items={[{ value: "members", label: "Mitglieder" }, { value: "log", label: "Protokoll" }]} />

      {!overview ? (
        failed ? null : <Card flush><SkeletonRows rows={5} label="Wird geladen…" /></Card>
      ) : view === "members" ? (
        <>
          <div className="ui-toolbar">
            <label className="ui-input-wrap">
              <Search aria-hidden="true" />
              <input className="ui-input" type="search" aria-label="Mitglieder durchsuchen" placeholder="Name oder E-Mail …" value={query} onChange={(event) => setQuery(event.target.value)} />
            </label>
            <Tabs label="Filter" value={filter} onChange={setFilter} items={[{ value: "all", label: "Alle" }, { value: "restricted", label: "Eingeschränkt" }, { value: "admins", label: "Admins" }]} />
          </div>
          <Card flush clip>
            {visibleMembers.length ? (
              <List>
                {visibleMembers.map((member) => {
                  const restriction = restrictionOf(member);
                  return (
                    <Row
                      key={member.id}
                      onClick={() => { setNotice(""); setOpenId(member.id); }}
                      leading={<Tile>{restriction ? (restriction.kind === "banned" ? <Ban /> : <Lock />) : initials(member.name)}</Tile>}
                      title={member.isSelf ? `${member.name} (du)` : member.name}
                      subtitle={[
                        ROLE_NAMES[member.role],
                        count(member.bookings, "Buchung", "Buchungen"),
                        count(member.receipts, "Beleg", "Belege"),
                        member.lastActivity ? `zuletzt ${shortDay(member.lastActivity)}` : "noch nichts erfasst",
                      ].join(" · ")}
                      trailing={
                        restriction ? <Status tone={restriction.kind === "banned" ? "danger" : "warning"}>{restrictionLabel(restriction)}</Status>
                          : member.status === "removed" ? <span className="ui-label-muted">Entfernt</span>
                            : member.status === "invited" ? <Status tone="warning">Eingeladen</Status>
                              : undefined
                      }
                    />
                  );
                })}
              </List>
            ) : (
              <EmptyState size="sm" title={filter === "restricted" ? "Niemand ist gesperrt oder gebannt" : "Niemand gefunden"} />
            )}
          </Card>
        </>
      ) : (
        <>
          <div className="ui-toolbar">
            <Select variant="toolbar" aria-label="Bereich" value={area} onChange={(value) => { setArea(value); setShown(PAGE); }} options={[{ value: "all", label: "Alle Bereiche" }, ...areas.map((value) => ({ value: value as string, label: value }))]} />
            <Select variant="toolbar" aria-label="Person" value={actor} onChange={(value) => { setActor(value); setShown(PAGE); }} options={[{ value: "all", label: "Alle Personen" }, ...actors.map(([id, name]) => ({ value: id, label: name }))]} />
          </div>
          <Card flush clip>
            {visibleEntries.length ? (
              <List>
                {visibleEntries.slice(0, shown).map((entry) => (
                  <Row
                    key={entry.id}
                    className="ui-row-wrap"
                    leading={<DateMark date={new Date(entry.at)} />}
                    title={entry.title}
                    subtitle={`${entry.actor} · ${when.format(new Date(entry.at))}${entry.reason ? ` · ${entry.reason}` : ""}`}
                  />
                ))}
              </List>
            ) : (
              <EmptyState size="sm" icon={<ShieldCheck />} title="Keine Einträge" />
            )}
            {visibleEntries.length > shown ? (
              <div className="ui-card-more"><Button size="sm" variant="ghost" onClick={() => setShown((value) => value + PAGE)}>Mehr anzeigen</Button></div>
            ) : null}
          </Card>
          {overview.truncated ? <p className="ui-label-muted">Gezeigt werden die letzten {overview.entries.length} Einträge. Ältere stehen im CSV-Export unter Berichte.</p> : null}
          {entries.some((entry) => !entry.actorId) ? <p className="ui-label-muted">„System“ steht bei automatischen Änderungen und bei Einträgen von früher, bei denen noch keine Person gespeichert wurde.</p> : null}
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

      {overview && !present.length ? <EmptyState icon={<LockOpen />} title="Noch keine Mitglieder" /> : null}
    </Page>
  );
}

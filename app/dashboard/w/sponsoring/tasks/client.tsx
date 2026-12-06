"use client";

import { ListChecks } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Alert, Button, Card, DateField, DateMark, EmptyState, Field, List, Page, Row, Section, Select, SkeletonRows } from "@/components/kit";
import { useAccess } from "@/components/auth/AccessProvider";
import { moveTaskDueDateByWeek } from "@/components/sponsoring/tasks/task-dates";
import { StatusBadge, daysUntil, needsAction, useSponsoring } from "@/components/sponsoring/shared";
import { useSponsorDialogs } from "@/components/sponsoring/useDialogs";
import { getSponsoringTeam, saveCompany, type SponsorCompany } from "@/features/sponsoring/actions/sponsoring";
import type { SponsoringData, SponsoringTeamData } from "@/features/sponsoring/types";
import { formatGermanDate, todayIso } from "@/lib/ui/calendar";

const parseDay = (iso: string) => new Date(`${iso}T00:00:00`);
type AssigneeFilter = "all" | "mine" | "unassigned";

const assigneeOptions = [
  { value: "all", label: "Alle" },
  { value: "mine", label: "Meine" },
  { value: "unassigned", label: "Ohne Zuständigen" },
] as const;

export default function SponsoringTasksPage({ initialData, initialTeam }: { initialData: SponsoringData | null; initialTeam: SponsoringTeamData | null }) {
  const { can } = useAccess();
  const { data, error, loading, reload } = useSponsoring(initialData);
  const { openDetail, openLog, dialogs } = useSponsorDialogs(data, () => { void reload(); });
  const [assigneeFilter, setAssigneeFilter] = useState<AssigneeFilter>("all");
  const [currentUserId, setCurrentUserId] = useState<string | null>(() => initialTeam?.team.find((member) => member.isSelf)?.id ?? null);
  const [identityError, setIdentityError] = useState(() => !initialTeam || !initialTeam.team.some((member) => member.isSelf));
  const [identityRound, setIdentityRound] = useState(0);
  const [loadIdentityInitially] = useState(initialTeam === null);
  const [movingId, setMovingId] = useState<string | null>(null);
  const [moveError, setMoveError] = useState("");
  const [moveNotice, setMoveNotice] = useState("");
  const [dateEditor, setDateEditor] = useState<{ id: string; value: string } | null>(null);

  useEffect(() => {
    if (identityRound === 0 && !loadIdentityInitially) return;
    let active = true;
    getSponsoringTeam()
      .then((result) => {
        if (!active) return;
        if (!result.ok) {
          setCurrentUserId(null);
          setIdentityError(true);
          return;
        }
        const currentUser = result.team.find((member) => member.isSelf);
        setCurrentUserId(currentUser?.id ?? null);
        setIdentityError(!currentUser);
      })
      .catch(() => {
        if (active) {
          setCurrentUserId(null);
          setIdentityError(true);
        }
      });
    return () => { active = false; };
  }, [identityRound, loadIdentityInitially]);

  const tasks = useMemo(() => (data?.companies ?? []).filter(needsAction), [data]);
  const visibleTasks = useMemo(() => tasks.filter((item) => {
    if (assigneeFilter === "mine") return currentUserId !== null && item.ownerId === currentUserId;
    if (assigneeFilter === "unassigned") return item.ownerId === null;
    return true;
  }), [tasks, assigneeFilter, currentUserId]);

  const groups = useMemo(() => {
    const dated = visibleTasks.filter((item) => item.nextStepOn).sort((a, b) => a.nextStepOn.localeCompare(b.nextStepOn));
    return [
      { title: "Überfällig", items: dated.filter((item) => daysUntil(item.nextStepOn) < 0) },
      { title: "Diese Woche", items: dated.filter((item) => daysUntil(item.nextStepOn) >= 0 && daysUntil(item.nextStepOn) <= 7) },
      { title: "Später", items: dated.filter((item) => daysUntil(item.nextStepOn) > 7) },
      { title: "Ohne Termin", items: visibleTasks.filter((item) => !item.nextStepOn) },
    ].filter((group) => group.items.length);
  }, [visibleTasks]);

  async function saveTaskDate(item: SponsorCompany, nextStepOn: string) {
    if (movingId) return;
    if (!nextStepOn) {
      setMoveError("Wähle einen neuen Termin aus.");
      return;
    }
    setMovingId(item.id);
    setMoveError("");
    setMoveNotice("");
    const result = await saveCompany({
      id: item.id,
      name: item.name,
      branch: item.branch,
      contactName: item.contactName,
      contactEmail: item.contactEmail,
      contactPhone: item.contactPhone,
      website: item.website,
      status: item.status,
      ownerId: item.ownerId,
      askedMinor: item.askedMinor,
      pledgedMinor: item.pledgedMinor,
      nextStep: item.nextStep,
      nextStepOn,
      notes: item.notes,
      packageId: item.packageId,
    }).catch(() => null);
    setMovingId(null);
    if (!result?.ok) {
      setMoveError(result?.error === "FORBIDDEN" ? "Dafür fehlt dir die Berechtigung." : "Der Termin konnte nicht verschoben werden.");
      return;
    }
    setDateEditor(null);
    setMoveNotice(`Termin für ${item.name} auf ${formatGermanDate(nextStepOn)} verschoben.`);
    void reload();
  }

  function openDateEditor(item: SponsorCompany) {
    const today = todayIso();
    const baseDate = item.nextStepOn && item.nextStepOn > today ? item.nextStepOn : today;
    setMoveError("");
    setMoveNotice("");
    setDateEditor({ id: item.id, value: moveTaskDueDateByWeek(baseDate, today) });
  }

  return (
    <Page title="Aufgaben" eyebrow="Sponsoring" description="Die nächsten Schritte bei offenen Firmen, nach Datum." aria-busy={loading}>
      {error ? <Alert tone="danger" action={<Button size="sm" onClick={() => { void reload(); }}>Erneut laden</Button>}>{error}</Alert> : null}
      {moveError ? <Alert tone="danger">{moveError}</Alert> : null}
      {moveNotice ? <Alert>{moveNotice}</Alert> : null}

      <div className="ui-toolbar sponsor-task-filters">
        <Field label="Zuständig">
          <Select aria-label="Zuständig" value={assigneeFilter} onChange={setAssigneeFilter} options={assigneeOptions} disabled={!currentUserId && !identityError} />
        </Field>
      </div>
      {assigneeFilter === "mine" && identityError ? (
        <Alert tone="warning" action={<Button size="sm" onClick={() => { setIdentityError(false); setIdentityRound((value) => value + 1); }}>Erneut versuchen</Button>}>
          Deine Zuständigkeit konnte nicht geladen werden.
        </Alert>
      ) : null}

      {loading && !data ? (
        <Card flush><SkeletonRows rows={4} label="Aufgaben werden geladen…" /></Card>
      ) : !groups.length ? (
        <Card>
          <EmptyState
            icon={<ListChecks />}
            title={tasks.length ? "Keine passenden Aufgaben" : "Keine offenen Aufgaben"}
            description={tasks.length ? "Ändere den Zuständigkeitsfilter, um weitere Aufgaben zu sehen." : "Trage bei einer Firma einen nächsten Schritt ein, zum Beispiel „Nachfassen per Telefon“ mit Datum."}
          />
        </Card>
      ) : (
        groups.map((group) => (
          <Section key={group.title} title={group.title} count={group.items.length}>
            <Card flush clip>
              <List>
                {group.items.map((item) => {
                  const days = item.nextStepOn ? daysUntil(item.nextStepOn) : null;
                  return (
                    <div key={item.id} className="sponsor-task-entry">
                      <Row
                        className={item.nextStepOn ? "sponsor-task-row" : "sponsor-task-row sponsor-task-row-undated"}
                        leading={item.nextStepOn ? <DateMark date={parseDay(item.nextStepOn)} /> : undefined}
                        title={item.nextStep || "Nächster Schritt offen"}
                        subtitle={`${item.name}${item.ownerName ? ` · ${item.ownerName}` : ""}`}
                        trailing={<>{days !== null && days < 0 ? <span className="ui-muted">{-days} Tage drüber</span> : null}<StatusBadge status={item.status} /></>}
                        actions={can("sponsoring:edit") ? (
                          <>
                            <Button size="sm" onClick={() => openLog(item.id)} disabled={Boolean(movingId)} aria-label={`Erledigt: ${item.nextStep || "Nächster Schritt"} bei ${item.name}`}>Erledigt</Button>
                            <Button size="sm" variant="secondary" onClick={() => { void saveTaskDate(item, moveTaskDueDateByWeek(item.nextStepOn, todayIso())); }} disabled={Boolean(movingId)} aria-busy={movingId === item.id} aria-label={`Termin bei ${item.name} um eine Woche verschieben`}>
                              {movingId === item.id ? "Wird verschoben …" : "Verschieben"}
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => openDateEditor(item)}
                              disabled={Boolean(movingId)}
                              aria-expanded={dateEditor?.id === item.id}
                              aria-controls={dateEditor?.id === item.id ? `sponsor-task-date-${item.id}` : undefined}
                              aria-label={`Termin bei ${item.name} für ein anderes Datum wählen`}
                            >
                              Datum wählen
                            </Button>
                          </>
                        ) : undefined}
                        onClick={() => openDetail(item.id)}
                      />
                      {dateEditor?.id === item.id ? (
                        <form
                          id={`sponsor-task-date-${item.id}`}
                          className="sponsor-task-date-form"
                          onSubmit={(event) => {
                            event.preventDefault();
                            void saveTaskDate(item, dateEditor.value);
                          }}
                        >
                          <Field label="Neuer Termin" className="sponsor-task-date-field">
                            <DateField
                              value={dateEditor.value}
                              min={todayIso()}
                              onChange={(value) => setDateEditor({ id: item.id, value })}
                              aria-label={`Neuer Termin für ${item.name}`}
                            />
                          </Field>
                          <Button type="submit" size="sm" variant="primary" disabled={Boolean(movingId)} aria-busy={movingId === item.id}>
                            {movingId === item.id ? "Wird gespeichert …" : "Termin speichern"}
                          </Button>
                          <Button type="button" size="sm" variant="ghost" onClick={() => setDateEditor(null)} disabled={Boolean(movingId)}>
                            Abbrechen
                          </Button>
                        </form>
                      ) : null}
                    </div>
                  );
                })}
              </List>
            </Card>
          </Section>
        ))
      )}
      {dialogs}
    </Page>
  );
}

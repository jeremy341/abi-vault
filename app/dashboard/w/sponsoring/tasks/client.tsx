"use client";

import { CalendarPlus, ListChecks } from "lucide-react";
import { useMemo, useState } from "react";
import { Alert, Button, ButtonLink, Card, DateField, DateMark, EmptyState, Field, List, Page, Row, Section, SkeletonRows, Tabs } from "@/components/kit";
import { useAccess } from "@/components/auth/AccessProvider";
import { attentionItems, attentionLabel } from "@/components/sponsoring/overview/attention";
import { StatusBadge, daysUntil, euroOrDash, needsAction, useSponsoring } from "@/components/sponsoring/shared";
import { moveTaskDueDateByWeek } from "@/components/sponsoring/tasks/task-dates";
import { useSponsorDialogs } from "@/components/sponsoring/useDialogs";
import { addActivity, type SponsorCompany } from "@/features/sponsoring/actions/sponsoring";
import { changeSponsorTask } from "@/features/sponsoring/actions/tasks";
import { berlinDay } from "@/features/sponsoring/berlin";
import { buildStepsCalendar, calendarFilename } from "@/features/sponsoring/export/ics";
import { matchesOwner } from "@/features/sponsoring/filters";
import { SPONSOR_STATUS_LABELS } from "@/features/sponsoring/schemas/sponsoring";
import { THANKS_DONE_SUMMARY, thanksDue } from "@/features/sponsoring/thanks";
import type { SponsoringData } from "@/features/sponsoring/types";
import { formatGermanDate } from "@/lib/ui/calendar";

const parseDay = (iso: string) => new Date(`${iso}T00:00:00`);
type AssigneeFilter = "all" | "me" | "unassigned";

export default function SponsoringTasksPage({ initialData }: { initialData: SponsoringData | null }) {
  const { can } = useAccess();
  const { data, error, loading, reload } = useSponsoring(initialData);
  const { openDetail, openDone, openPlan, openNew, openMessage, dialogs } = useSponsorDialogs(data, () => { void reload(); });
  const [assignee, setAssignee] = useState<AssigneeFilter>("all");
  const [movingId, setMovingId] = useState<string | null>(null);
  const [moveError, setMoveError] = useState("");
  const [moveNotice, setMoveNotice] = useState("");
  const [dateEditor, setDateEditor] = useState<{ id: string; value: string } | null>(null);
  const mayEdit = can("sponsoring:edit");
  const viewerId = data?.viewerId ?? "";

  const tasks = useMemo(() => (data?.companies ?? []).filter(needsAction), [data]);
  /* Open conversations nobody has planned anything for: without this they would never show up here. */
  const unplanned = useMemo(() => attentionItems(data?.companies ?? [], berlinDay())
    .filter((item) => (item.reason === "quiet" || item.reason === "unplanned") && !needsAction(item.company)), [data]);
  /* Paid, but nobody has said thank you yet. */
  const thanks = useMemo(() => thanksDue(data?.companies ?? [], data?.activities ?? []), [data]);
  const counts = useMemo(() => {
    const all = [...tasks, ...unplanned.map((item) => item.company), ...thanks];
    const count = (owner: AssigneeFilter) => all.filter((company) => matchesOwner(company, owner, viewerId)).length;
    return { all: all.length, me: count("me"), unassigned: count("unassigned") };
  }, [tasks, unplanned, thanks, viewerId]);
  const visibleTasks = useMemo(() => tasks.filter((item) => matchesOwner(item, assignee, viewerId)), [tasks, assignee, viewerId]);
  const visibleUnplanned = useMemo(() => unplanned.filter((item) => matchesOwner(item.company, assignee, viewerId)), [unplanned, assignee, viewerId]);
  const visibleThanks = useMemo(() => thanks.filter((item) => matchesOwner(item, assignee, viewerId)), [thanks, assignee, viewerId]);
  const datedTasks = useMemo(() => visibleTasks.filter((item) => item.nextStepOn), [visibleTasks]);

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
    /* Changes only this step. Another editor's newer task is never overwritten from an old list. */
    const result = await changeSponsorTask({ companyId: item.id, step: item.nextStep, date: item.nextStepOn, dueOn: nextStepOn }).catch(() => null);
    setMovingId(null);
    if (!result?.ok) {
      if (result?.error === "STALE_TASK") {
        setMoveError("Die Aufgabe wurde inzwischen geändert. Prüfe den aktuellen Stand.");
        setDateEditor(null);
        void reload();
      } else {
        setMoveError(result?.error === "FORBIDDEN" ? "Dafür fehlt dir die Berechtigung." : "Der Termin konnte nicht verschoben werden.");
      }
      return;
    }
    setDateEditor(null);
    setMoveNotice(`Termin für ${item.name} auf ${formatGermanDate(nextStepOn)} verschoben.`);
    void reload();
  }

  async function markThanked(item: SponsorCompany) {
    if (movingId) return;
    setMovingId(item.id);
    setMoveError("");
    setMoveNotice("");
    const result = await addActivity({ companyId: item.id, kind: "note", occurredOn: berlinDay(), summary: THANKS_DONE_SUMMARY, newStatus: null, nextStep: null, nextStepOn: null }).catch(() => null);
    setMovingId(null);
    if (!result?.ok) {
      setMoveError(result?.error === "FORBIDDEN" ? "Dafür fehlt dir die Berechtigung." : "Der Eintrag konnte nicht gespeichert werden. Versuche es noch einmal.");
      return;
    }
    setMoveNotice(`${item.name} steht jetzt als bedankt im Verlauf.`);
    void reload();
  }

  /* The file is built from what the list shows right now, and only when the button is pressed. */
  function downloadCalendar() {
    if (!datedTasks.length) return;
    const now = new Date();
    const text = buildStepsCalendar(datedTasks.map((item) => ({
      companyId: item.id,
      companyName: item.name,
      step: item.nextStep,
      day: item.nextStepOn,
      ownerName: item.ownerName,
      statusLabel: SPONSOR_STATUS_LABELS[item.status].label,
    })), now);
    const url = URL.createObjectURL(new Blob([text], { type: "text/calendar;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = calendarFilename(now);
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMoveError("");
    setMoveNotice(`${datedTasks.length} ${datedTasks.length === 1 ? "Termin" : "Termine"} als Kalenderdatei gespeichert. Öffne die Datei, dann fragt dein Kalender, ob er sie übernehmen soll. Spätere Änderungen in Abi Vault kommen nicht von selbst dorthin: Lade die Datei dann noch einmal.`);
  }

  function openDateEditor(item: SponsorCompany) {
    const today = berlinDay();
    const baseDate = item.nextStepOn && item.nextStepOn > today ? item.nextStepOn : today;
    setMoveError("");
    setMoveNotice("");
    setDateEditor({ id: item.id, value: moveTaskDueDateByWeek(baseDate, today) });
  }

  const nothing = !groups.length && !visibleUnplanned.length && !visibleThanks.length;

  return (
    <Page
      className="sponsor-tasks-page"
      title="Aufgaben"
      eyebrow="Sponsoring"
      description="Hier steht, was als Nächstes zu tun ist: geplante Schritte, Firmen ohne Plan und Firmen, bei denen ihr euch noch bedanken solltet."
      aria-busy={loading}
      actions={datedTasks.length ? (
        <Button variant="secondary" onClick={downloadCalendar}>
          <CalendarPlus aria-hidden="true" />{assignee === "me" ? "Meine Termine für den Kalender" : assignee === "unassigned" ? "Diese Termine für den Kalender" : "Termine für den Kalender"}
        </Button>
      ) : undefined}
    >
      {error ? <Alert tone="danger" action={<Button size="sm" onClick={() => { void reload(); }}>Erneut laden</Button>}>{error}</Alert> : null}
      {moveError ? <Alert tone="danger">{moveError}</Alert> : null}
      {moveNotice ? <Alert tone="success">{moveNotice}</Alert> : null}

      {counts.all ? (
        <Tabs
          label="Zuständigkeit filtern"
          value={assignee}
          onChange={setAssignee}
          items={[
            { value: "all", label: "Alle", count: counts.all },
            { value: "me", label: "Meine", count: counts.me },
            { value: "unassigned", label: "Ohne Zuständige", count: counts.unassigned },
          ]}
        />
      ) : null}

      {loading && !data ? (
        <Card flush><SkeletonRows rows={4} label="Aufgaben werden geladen…" /></Card>
      ) : !data ? null : nothing ? (
        <Card>
          <EmptyState
            icon={<ListChecks />}
            title={counts.all ? "Keine passenden Aufgaben" : "Keine offenen Aufgaben"}
            description={counts.all
              ? "Hier ist für diese Auswahl nichts offen."
              : data.companies.length
                ? "Aufgaben entstehen, wenn ihr bei einer Firma einen nächsten Schritt eintragt, zum Beispiel „Nachfassen per Telefon“ mit Datum."
                : "Aufgaben entstehen aus den nächsten Schritten bei euren Firmen. Tragt zuerst eine Firma ein."}
            action={counts.all
              ? <Button onClick={() => setAssignee("all")}>Alle anzeigen</Button>
              : data.companies.length
                ? <ButtonLink variant="primary" href="/dashboard/w/sponsoring/companies">Zu den Firmen</ButtonLink>
                : mayEdit ? <Button variant="primary" onClick={openNew}>Firma hinzufügen</Button> : undefined}
          />
        </Card>
      ) : (
        <>
          {groups.map((group) => (
            <Section key={group.title} title={group.title} count={group.items.length}>
              <Card flush clip>
                <List>
                  {group.items.map((item) => {
                    const days = item.nextStepOn ? daysUntil(item.nextStepOn) : null;
                    const editing = dateEditor?.id === item.id;
                    return (
                      <div key={item.id} className="sponsor-task-entry">
                        <Row
                          className={item.nextStepOn ? "sponsor-task-row" : "sponsor-task-row sponsor-task-row-undated"}
                          leading={item.nextStepOn ? <DateMark date={parseDay(item.nextStepOn)} /> : undefined}
                          title={item.nextStep || "Nächster Schritt offen"}
                          subtitle={`${item.name}${item.ownerName ? ` · ${item.ownerName}` : ""}`}
                          trailing={<>{days !== null && days < 0 ? <span className="sponsor-task-late">{days === -1 ? "1 Tag drüber" : `${-days} Tage drüber`}</span> : null}<StatusBadge status={item.status} /></>}
                          actions={mayEdit ? (
                            <>
                              <Button size="sm" onClick={() => openDone(item.id)} disabled={Boolean(movingId)} aria-label={`Erledigt: ${item.nextStep || "Nächster Schritt"} bei ${item.name}`}>Erledigt</Button>
                              <Button size="sm" onClick={() => { void saveTaskDate(item, moveTaskDueDateByWeek(item.nextStepOn, berlinDay())); }} disabled={Boolean(movingId)} aria-busy={movingId === item.id} aria-label={`Termin bei ${item.name} um eine Woche verschieben`}>
                                {movingId === item.id ? "Speichert …" : "+1 Woche"}
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => { if (editing) setDateEditor(null); else openDateEditor(item); }}
                                disabled={Boolean(movingId)}
                                aria-expanded={editing}
                                aria-controls={editing ? `sponsor-task-date-${item.id}` : undefined}
                                aria-label={`Termin bei ${item.name} für ein anderes Datum wählen`}
                              >
                                Datum
                              </Button>
                            </>
                          ) : undefined}
                          onClick={() => openDetail(item.id)}
                        />
                        {editing ? (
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
                                min={berlinDay()}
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
          ))}
          {visibleUnplanned.length ? (
            <Section title="Nichts geplant" count={visibleUnplanned.length}>
              <Card flush clip>
                <List>
                  {visibleUnplanned.map((item) => (
                    <Row
                      key={item.company.id}
                      className="sponsor-attention-row"
                      title={item.company.name}
                      subtitle={`${attentionLabel(item)}${item.company.ownerName ? ` · ${item.company.ownerName}` : ""}`}
                      onClick={() => openDetail(item.company.id)}
                      actions={mayEdit ? (
                        <>
                          <Button size="sm" onClick={() => openPlan(item.company.id)} aria-label={`Nächsten Schritt bei ${item.company.name} planen`}>Planen</Button>
                          <Button size="sm" variant="secondary" onClick={() => openMessage(item.company.id, "followup")} aria-label={`Nachfrage an ${item.company.name} vorbereiten`}>Nachfassen</Button>
                        </>
                      ) : undefined}
                    />
                  ))}
                </List>
              </Card>
            </Section>
          ) : null}
          {visibleThanks.length ? (
            <Section title="Danke sagen" count={visibleThanks.length}>
              <Card flush clip>
                <List>
                  {visibleThanks.map((item) => (
                    <Row
                      key={item.id}
                      className="sponsor-attention-row"
                      title={item.name}
                      subtitle={`Bezahlt: ${euroOrDash(item.pledgedMinor)}${item.contactName ? ` · ${item.contactName}` : ""}${item.ownerName ? ` · ${item.ownerName}` : ""}`}
                      onClick={() => openDetail(item.id)}
                      actions={mayEdit ? (
                        <>
                          <Button size="sm" onClick={() => openMessage(item.id, "thanks")} disabled={Boolean(movingId)} aria-label={`Danke an ${item.name} vorbereiten`}>Danke schreiben</Button>
                          <Button size="sm" variant="ghost" onClick={() => { void markThanked(item); }} disabled={Boolean(movingId)} aria-busy={movingId === item.id} aria-label={`${item.name} ist schon bedankt`}>
                            {movingId === item.id ? "Speichert …" : "Schon bedankt"}
                          </Button>
                        </>
                      ) : undefined}
                    />
                  ))}
                </List>
              </Card>
              <p className="ui-muted sponsor-section-note">Diese Firmen haben bezahlt, im Verlauf steht aber noch kein Dank. Als bedankt gilt eine Firma, sobald ein Eintrag mit „Danke“ beginnt. Abi Vault verschickt nichts selbst.</p>
            </Section>
          ) : null}
        </>
      )}
      {dialogs}
    </Page>
  );
}

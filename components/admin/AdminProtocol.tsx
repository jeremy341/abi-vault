"use client";

import { ChevronDown, Download, Search, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Button, Card, DateField, EmptyState, Facts, Field, List, Row, Select, SkeletonRows } from "@/components/kit";
import { downloadCsv } from "@/components/audit/download";
import { getAdminProtocol, type AdminAuditEntry } from "@/features/admin/actions/admin";
import { TOPIC_LABEL, type ChangeTopic } from "@/features/admin/change-sentence";
import { NO_FILTER, WINDOW_LABEL, dayHeading, filterLog, type LogFilter, type LogWindow } from "@/features/admin/log-filter";
import { buildAuditCsv } from "@/features/audit/csv";
import { dateKey } from "@/features/audit/filter";

const time = new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" });
const stamp = new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
const number = (value: number) => value.toLocaleString("de-DE");
const ALL = "__all__";
const FIRST = 60;
const MORE = 100;
const WINDOWS: ReadonlyArray<LogWindow> = ["today", "week", "month"];

type Entry = AdminAuditEntry & { text: string };

/** What a line says when it is opened: the few fields that changed, then who and when. */
function detailItems(entry: Entry) {
  const items = entry.details.map((detail) => ({
    label: detail.label,
    value: detail.before !== null && detail.after !== null
      ? `${detail.before} → ${detail.after}`
      : detail.after ?? (detail.before ? `${detail.before} (entfernt)` : "–"),
  }));
  items.push({ label: "Bereich", value: TOPIC_LABEL[entry.topic] });
  items.push({ label: "Wer", value: entry.actor });
  items.push({ label: "Wann", value: stamp.format(new Date(entry.at)) });
  if (entry.reason) items.push({ label: "Grund", value: entry.reason });
  return items;
}

/** Zugänge: who changed what, as sentences, newest first and grouped by day. Read only once the view is opened. */
export function AdminProtocol() {
  const [protocol, setProtocol] = useState<{ entries: Entry[]; capped: boolean; now: Date } | null>(null);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState<LogFilter>(NO_FILTER);
  const [moreFilters, setMoreFilters] = useState(false);
  const [shown, setShown] = useState(FIRST);
  const [openId, setOpenId] = useState("");

  const load = useCallback(async () => {
    try {
      const result = await getAdminProtocol();
      if (!result.ok) throw new Error("load");
      /* The clock is read here, after the data arrived, never during the first render. */
      setProtocol({
        entries: result.entries.map((entry) => ({ ...entry, text: [entry.sentence, entry.actor, entry.reason ?? "", TOPIC_LABEL[entry.topic]].join(" ") })),
        capped: result.capped,
        now: new Date(),
      });
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  const entries = protocol?.entries;
  const now = protocol?.now;
  const filtered = useMemo(() => (entries && now ? filterLog(entries, filter, now) : []), [entries, filter, now]);
  const people = useMemo(() => [...new Set((entries ?? []).map((entry) => entry.actor))].sort((a, b) => a.localeCompare(b, "de")), [entries]);
  const topics = useMemo(() => [...new Set((entries ?? []).map((entry) => entry.topic))].sort((a, b) => TOPIC_LABEL[a].localeCompare(TOPIC_LABEL[b], "de")), [entries]);

  const days = useMemo(() => {
    const groups: { day: string; rows: Entry[] }[] = [];
    for (const entry of filtered.slice(0, shown)) {
      const day = dateKey(entry.at);
      const last = groups[groups.length - 1];
      if (last && last.day === day) last.rows.push(entry);
      else groups.push({ day, rows: [entry] });
    }
    return groups;
  }, [filtered, shown]);
  const perDay = useMemo(() => {
    const totals = new Map<string, number>();
    for (const entry of filtered) totals.set(dateKey(entry.at), (totals.get(dateKey(entry.at)) ?? 0) + 1);
    return totals;
  }, [filtered]);

  if (failed) return <Alert tone="danger" action={<Button size="sm" onClick={() => { setFailed(false); void load(); }}>Erneut laden</Button>}>Der Änderungsverlauf konnte nicht geladen werden. Versuche es gleich noch einmal.</Alert>;
  if (!protocol || !now) return <Card flush><SkeletonRows rows={6} label="Änderungsverlauf wird geladen…" /></Card>;

  const set = (patch: Partial<LogFilter>) => { setFilter((current) => ({ ...current, ...patch })); setShown(FIRST); };
  const chosen = [filter.topic, filter.person, filter.from, filter.to].filter(Boolean).length;
  const narrowed = Boolean(chosen || filter.query.trim() || filter.window !== "all");
  const onlyLocks = filter.topic === "sperren";
  const onlyPeople = filter.topic === "personen";

  function download() {
    const rows = filtered.map((entry) => [
      stamp.format(new Date(entry.at)),
      TOPIC_LABEL[entry.topic],
      entry.sentence,
      entry.actor,
      entry.reason ?? "",
      entry.details.map((detail) => `${detail.label}: ${detail.before !== null && detail.after !== null ? `${detail.before} → ${detail.after}` : detail.after ?? detail.before ?? ""}`).join("; "),
    ]);
    downloadCsv("aenderungsverlauf.csv", buildAuditCsv(["Zeit", "Bereich", "Was ist passiert", "Person", "Grund", "Einzelheiten"], rows));
  }

  if (!protocol.entries.length) {
    return <Card><EmptyState title="Noch nichts geändert" description="Sobald jemand etwas anlegt oder ändert, steht es hier als Satz." size="sm" /></Card>;
  }

  return (
    <>
      <div className="ui-toolbar admin-log-toolbar">
        <label className="ui-input-wrap">
          <Search aria-hidden="true" />
          <input className="ui-input" type="search" aria-label="Änderungen durchsuchen" placeholder="Name, Buchung oder Wort suchen …" value={filter.query} onChange={(event) => set({ query: event.target.value })} />
        </label>
        <Button onClick={download} disabled={!filtered.length} title="Lädt die angezeigten Änderungen als CSV-Datei herunter. Du kannst sie mit Excel öffnen.">
          <Download aria-hidden="true" /> Als Tabelle herunterladen
        </Button>
      </div>

      <div className="ui-chips admin-log-chips" role="group" aria-label="Schnellfilter">
        {WINDOWS.map((window) => (
          <button key={window} type="button" aria-pressed={filter.window === window} onClick={() => set({ window: filter.window === window ? "all" : window })}>
            {WINDOW_LABEL[window]}
          </button>
        ))}
        <button type="button" aria-pressed={onlyLocks} onClick={() => set({ topic: onlyLocks ? "" : "sperren" })}>Nur Sperren</button>
        <button type="button" aria-pressed={onlyPeople} onClick={() => set({ topic: onlyPeople ? "" : "personen" })}>Nur Personen</button>
        <button type="button" className="admin-log-more" aria-expanded={moreFilters} aria-controls="admin-log-filters" onClick={() => setMoreFilters((open) => !open)}>
          {chosen ? `Mehr Filter (${chosen})` : "Mehr Filter"}
        </button>
      </div>

      <div id="admin-log-filters" className="admin-log-filters" data-open={moreFilters || undefined}>
        <Field label="Bereich">
          <Select aria-label="Bereich" value={filter.topic || ALL} onChange={(value) => set({ topic: value === ALL ? "" : (value as ChangeTopic) })} options={[{ value: ALL, label: "Alle" }, ...topics.map((topic) => ({ value: topic, label: TOPIC_LABEL[topic] }))]} />
        </Field>
        <Field label="Person">
          <Select aria-label="Person" value={filter.person || ALL} onChange={(value) => set({ person: value === ALL ? "" : value })} options={[{ value: ALL, label: "Alle" }, ...people.map((person) => ({ value: person, label: person }))]} />
        </Field>
        <Field label="Von"><DateField value={filter.from} onChange={(value) => set({ from: value })} aria-label="Von" /></Field>
        <Field label="Bis"><DateField value={filter.to} onChange={(value) => set({ to: value })} aria-label="Bis" /></Field>
      </div>

      <div className="admin-log-result">
        <p className="ui-label-muted" role="status">
          {narrowed ? `${number(filtered.length)} von ${number(protocol.entries.length)} Änderungen` : `${number(protocol.entries.length)} Änderungen`}
        </p>
        {narrowed ? (
          <Button size="sm" variant="ghost" onClick={() => { setFilter(NO_FILTER); setShown(FIRST); }}>
            <X aria-hidden="true" /> Filter zurücksetzen
          </Button>
        ) : null}
      </div>

      {protocol.capped ? (
        <Alert tone="warning">Hier stehen die neuesten {number(protocol.entries.length)} Änderungen. Ältere fehlen hier und in der Tabelle, damit die Seite schnell bleibt.</Alert>
      ) : null}

      <Card flush clip aria-label="Änderungsverlauf">
        {filtered.length ? (
          <>
            <p className="admin-log-hint">Tippe auf eine Zeile, um Einzelheiten zu sehen.</p>
            {days.map((group) => {
              const total = perDay.get(group.day) ?? group.rows.length;
              return (
                <section className="admin-log-day" key={group.day}>
                  <h2 className="admin-log-day-head">
                    <span>{dayHeading(group.day, now)}</span>
                    <span>{number(total)} {total === 1 ? "Änderung" : "Änderungen"}</span>
                  </h2>
                  <List>
                    {group.rows.map((entry) => {
                      const open = openId === entry.id;
                      return (
                        <div className="admin-log-item" key={entry.id}>
                          <Row
                            className="ui-row-wrap"
                            title={entry.sentence}
                            subtitle={[`${time.format(new Date(entry.at))} Uhr`, entry.reason ? `Grund: ${entry.reason}` : ""].filter(Boolean).join(" · ")}
                            aria-expanded={open}
                            onClick={() => setOpenId(open ? "" : entry.id)}
                            trailing={
                              <span className="admin-log-more-text">
                                <span>{open ? "Details ausblenden" : "Details anzeigen"}</span>
                                <ChevronDown className="admin-log-chevron" aria-hidden="true" size={16} />
                              </span>
                            }
                          />
                          {open ? <div className="admin-log-details"><Facts items={detailItems(entry)} /></div> : null}
                        </div>
                      );
                    })}
                  </List>
                </section>
              );
            })}
            {filtered.length > shown ? (
              <div className="ui-card-more">
                <Button variant="ghost" onClick={() => setShown((value) => value + MORE)}>Mehr anzeigen ({number(Math.min(shown, filtered.length))} von {number(filtered.length)})</Button>
              </div>
            ) : null}
          </>
        ) : (
          <EmptyState title="Keine passenden Änderungen" description="Nimm einen Filter heraus oder ändere die Suche." size="sm" action={<Button size="sm" onClick={() => { setFilter(NO_FILTER); setShown(FIRST); }}>Filter zurücksetzen</Button>} />
        )}
      </Card>
      {protocol.entries.some((entry) => !entry.actorId) ? <p className="ui-label-muted">„Das System“ steht bei automatischen Änderungen und bei Einträgen von früher, bei denen noch keine Person gespeichert wurde.</p> : null}
    </>
  );
}

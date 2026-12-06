"use client";

import {
  ArrowRight, BookOpen, Building2, CalendarCheck, ChevronDown, CircleHelp, Coins, Compass, EyeOff,
  Pencil, Receipt, Search, SearchCheck, Target, Users, Wallet, type LucideIcon,
} from "lucide-react";
import { useMemo, useState, useSyncExternalStore } from "react";
import { useEffect } from "react";
import { Button, ButtonLink, Card, EmptyState, List, Page, Tile } from "@/components/kit";
import { useAccess } from "@/components/auth/AccessProvider";
import { requestTour } from "@/components/onboarding/tour-events";
import { restoreGettingStarted, restoreStudentGuide } from "@/components/dashboard/device-flag";
import { HOME_SCREEN_TOPIC, topicsForRole, type HelpIcon, type HelpTopic } from "@/features/help/content";
import { openablePaths, visibleLinks } from "@/features/help/links";
import { searchTopics } from "@/features/help/search";
import type { AppRole } from "@/features/auth/permissions";
import { MoneyFlow, RolesTable } from "./figures";
import { HomeScreenHint } from "./HomeScreenHint";

const ICONS: Record<HelpIcon, LucideIcon> = {
  compass: Compass, wallet: Wallet, pencil: Pencil, receipt: Receipt, coins: Coins, calendar: CalendarCheck,
  search: SearchCheck, target: Target, building: Building2, users: Users, "eye-off": EyeOff, question: CircleHelp, book: BookOpen,
};

/** The part of the address after "#", read without touching `window` during the first render. */
function subscribeToHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  window.addEventListener("popstate", onChange);
  return () => {
    window.removeEventListener("hashchange", onChange);
    window.removeEventListener("popstate", onChange);
  };
}
const readHash = () => {
  try { return decodeURIComponent(window.location.hash.slice(1)); } catch { return ""; }
};
const readServerHash = () => "";

type Screen = { hash: string; query: string; choices: Readonly<Record<string, boolean>> };

function Topic({ topic, role, open, onToggle, links }: { topic: HelpTopic; role: AppRole | null; open: boolean; onToggle: () => void; links: ReadonlyArray<{ label: string; href: string }> }) {
  const Icon = ICONS[topic.icon];
  const note = role ? topic.roleNotes?.[role] : undefined;
  const buttonId = `help-${topic.id}-button`;
  const panelId = `help-${topic.id}-panel`;
  return (
    <div className="help-topic" id={topic.id} data-open={open || undefined}>
      <h2 className="help-topic-heading">
        <button type="button" id={buttonId} className="ui-row help-topic-head" aria-expanded={open} aria-controls={panelId} onClick={onToggle}>
          <span className="ui-row-lead"><Tile><Icon /></Tile></span>
          <span className="ui-row-text">
            <span className="ui-row-title">{topic.title}</span>
            <span className="ui-row-sub">{topic.summary}</span>
          </span>
          <ChevronDown className="help-chevron" aria-hidden="true" />
        </button>
      </h2>
      <div id={panelId} role="region" aria-labelledby={buttonId} className="help-panel" hidden={!open}>
        {open && topic.id === HOME_SCREEN_TOPIC ? <HomeScreenHint topicButtonId={buttonId} /> : null}
        {topic.figure === "roles" ? <RolesTable /> : null}
        {topic.body.map((text) => <p key={text}>{text}</p>)}
        {note ? <p className="help-note">{note}</p> : null}
        {topic.steps ? (
          <>
            <h3>So geht’s</h3>
            <ol className="help-steps">{topic.steps.map((step) => <li key={step}>{step}</li>)}</ol>
          </>
        ) : null}
        {topic.lists?.map((list) => (
          <section key={list.title ?? "terms"} className="help-terms">
            {list.title ? <h3>{list.title}</h3> : null}
            <dl>
              {list.items.map((item) => (
                <div key={item.term}>
                  <dt>{item.term}</dt>
                  <dd>{item.meaning}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
        {topic.qa ? (
          <dl className="help-qa">
            {topic.qa.map((item) => (
              <div key={item.question}>
                <dt>{item.question}</dt>
                <dd>{item.answer}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        {links.length ? (
          <>
            <h3>Das kannst du hier tun</h3>
            <div className="help-links">
              {links.map((link) => (
                <ButtonLink key={link.href} href={link.href} size="sm">
                  {link.label} <ArrowRight aria-hidden="true" />
                </ButtonLink>
              ))}
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}

/** The whole Hilfe page. The text is plain data; nothing here asks the database for anything. */
export function HelpPage({ showReimbursements = false }: { showReimbursements?: boolean }) {
  const { role, can, workspaces } = useAccess();
  const hash = useSyncExternalStore(subscribeToHash, readHash, readServerHash);
  const [saved, setSaved] = useState<Screen>({ hash: "", query: "", choices: {} });
  /* A new #address starts from a clean screen: no search that hides the topic, no earlier taps. */
  const screen: Screen = saved.hash === hash ? saved : { hash, query: "", choices: {} };

  const topics = useMemo(() => topicsForRole(role), [role]);
  const openable = useMemo(
    () => openablePaths(workspaces.map((workspace) => workspace.key), { can, showReimbursements }),
    [workspaces, can, showReimbursements],
  );
  const results = useMemo(() => searchTopics(topics, screen.query), [topics, screen.query]);
  const searching = screen.query.trim().length > 0;
  const target = topics.some((topic) => topic.id === hash) ? hash : "";
  const [restored, setRestored] = useState(false);
  const isStudent = role === "student";
  const restore = () => {
    if (isStudent) restoreStudentGuide(); else restoreGettingStarted();
    setRestored(true);
  };

  useEffect(() => {
    if (!target) return;
    const timer = window.setTimeout(() => document.getElementById(target)?.scrollIntoView({ block: "start" }), 80);
    return () => window.clearTimeout(timer);
  }, [target]);

  const isOpen = (topic: HelpTopic) => screen.choices[topic.id] ?? (topic.id === target || (searching && results.length === 1));
  const toggle = (topic: HelpTopic) => setSaved({ ...screen, choices: { ...screen.choices, [topic.id]: !isOpen(topic) } });
  const search = (query: string) => setSaved({ ...screen, query });

  return (
    <Page
      title="Hilfe"
      width="narrow"
      actions={(
        <>
          <Button variant="secondary" onClick={(event) => requestTour(event.currentTarget)}>Rundgang nochmal ansehen</Button>
          {role ? (
            <Button variant="secondary" onClick={restore} disabled={restored}>
              {restored ? "Steht wieder auf der Übersicht" : isStudent ? "„So liest du diese Seite“ wieder anzeigen" : "„Erste Schritte“ wieder anzeigen"}
            </Button>
          ) : null}
        </>
      )}
      description="So funktioniert Abi Vault: Hier erklären wir dir in einfachen Worten, was du tun kannst und warum.">
      {searching ? null : (
        <Card title="Der Weg des Geldes" description="Das ist alles, was in der Klassenkasse passiert.">
          <MoneyFlow />
        </Card>
      )}

      <div className="ui-toolbar help-toolbar">
        <label className="ui-input-wrap">
          <Search aria-hidden="true" />
          <input
            className="ui-input"
            type="search"
            autoComplete="off"
            aria-label="Hilfe durchsuchen"
            placeholder="Wonach suchst du? Zum Beispiel „Beleg“"
            value={screen.query}
            onChange={(event) => search(event.target.value)}
          />
        </label>
      </div>
      <p className="help-count" role="status" aria-live="polite">
        {searching ? (results.length === 1 ? "1 Thema gefunden" : `${results.length} von ${topics.length} Themen gefunden`) : ""}
      </p>

      {results.length ? (
        <Card flush clip>
          <List>
            {results.map((topic) => (
              <Topic
                key={topic.id}
                topic={topic}
                role={role}
                open={isOpen(topic)}
                onToggle={() => toggle(topic)}
                links={visibleLinks(topic, openable)}
              />
            ))}
          </List>
        </Card>
      ) : (
        <Card>
          <EmptyState
            title="Dazu haben wir nichts gefunden"
            description="Versuche ein einfacheres Wort, zum Beispiel „Beleg“, „Kasse“ oder „Rolle“."
            action={<Button onClick={() => search("")}>Suche leeren</Button>}
          />
        </Card>
      )}
    </Page>
  );
}

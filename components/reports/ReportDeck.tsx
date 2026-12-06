"use client";

import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Button, Meter } from "@/components/kit";
import { Dialog, DialogCloseButton } from "@/components/ui/dialog";
import type { Story, StoryRow } from "@/features/reports/story";

/** One screen of the presentation. */
type Slide = { key: string; title: string; render: () => ReactNode };

const SWIPE_PX = 60;

/** A row with the big figure first: how much of every 100 euros, or the amount itself. */
function DeckRows({ rows, label, lead }: { rows: ReadonlyArray<StoryRow>; label: string; lead: "share" | "amount" }) {
  return (
    <ul className="reports-deck-rows" aria-label={label}>
      {rows.map((row) => (
        <li key={row.name}>
          <span className="reports-deck-big">{lead === "share" ? `${row.share} €` : row.amount}</span>
          <span className="reports-deck-name">
            <b title={row.name}>{row.name}</b>
            <span>{lead === "share" ? `${row.amount} insgesamt` : `${row.share} %`}</span>
          </span>
          <Meter value={row.share} label={`${row.name}: ${row.share} Prozent`} />
        </li>
      ))}
    </ul>
  );
}

function slidesFor(story: Story): Slide[] {
  if (story.empty) {
    return [{
      key: "empty",
      title: "Noch keine Buchungen",
      render: () => <p className="reports-deck-lead">{story.periodStart} wurde noch nichts gebucht. Sobald das Komitee Einnahmen oder Ausgaben erfasst, erscheinen sie hier.</p>,
    }];
  }
  const slides: Slide[] = [{
    key: "total",
    title: "Unser Geld in Zahlen",
    render: () => (
      <>
        <p className="reports-deck-lead">{story.periodStart}</p>
        <dl className="reports-deck-figures">
          <div><dt>Einnahmen</dt><dd>{story.income}</dd></div>
          <div><dt>Ausgaben</dt><dd>{story.expense}</dd></div>
        </dl>
        <p className="reports-deck-result" data-tone={story.netTone}>{story.resultSentence}</p>
      </>
    ),
  }];
  if (story.sources) {
    const sources = story.sources;
    slides.push({
      key: "sources",
      title: "Woher kam das Geld?",
      render: () => sources.length
        ? <DeckRows rows={sources} label="Einnahmen nach Herkunft" lead="amount" />
        : <p className="reports-deck-lead">In diesem Zeitraum gab es keine Einnahmen.</p>,
    });
  }
  if (story.uses) {
    const uses = story.uses;
    slides.push({
      key: "uses",
      title: "Wohin ging das Geld?",
      render: () => uses.length
        ? (
          <>
            <p className="reports-deck-lead">Von 100 € Ausgaben gingen:</p>
            <DeckRows rows={uses} label="Ausgaben je 100 Euro" lead="share" />
          </>
        )
        : <p className="reports-deck-lead">In diesem Zeitraum gab es keine Ausgaben.</p>,
    });
  }
  if (story.goals.length) {
    const goals = story.goals;
    slides.push({
      key: "goals",
      title: "Unsere Ziele",
      render: () => (
        <ul className="reports-deck-goals" aria-label="Sparziele">
          {goals.map((goal) => (
            <li key={goal.id}>
              <span className="reports-deck-name">
                <b title={goal.name}>{goal.name}</b>
                <span>{goal.done ? "Geschafft!" : `${goal.percent} %`}</span>
              </span>
              <Meter value={goal.percent} tone={goal.done ? "success" : undefined} label={`${goal.name}: ${goal.percent} Prozent`} />
              <span className="reports-deck-sub">{goal.saved} von {goal.target}</span>
            </li>
          ))}
        </ul>
      ),
    });
  }
  return slides;
}

/**
 * The Auswertung as a presentation for a class meeting or parents' evening: one idea per screen, big
 * type, nothing but figures the whole class may see. It is only mounted after a tap, so it adds
 * nothing to the first render.
 */
export function ReportDeck({ story, onClose }: { story: Story; onClose: () => void }) {
  const slides = useMemo(() => slidesFor(story), [story]);
  const [index, setIndex] = useState(0);
  const start = useRef<{ x: number; y: number } | null>(null);
  const last = slides.length - 1;
  const slide = slides[Math.min(index, last)];

  const go = useCallback((step: number) => setIndex((current) => Math.max(0, Math.min(last, current + step))), [last]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === "ArrowRight" || event.key === "PageDown") { event.preventDefault(); go(1); }
      if (event.key === "ArrowLeft" || event.key === "PageUp") { event.preventDefault(); go(-1); }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [go]);

  return (
    <Dialog label="Präsentation der Abi-Finanzen" onClose={onClose} size="xl" overlayClassName="reports-deck-overlay" dialogClassName="reports-deck">
      <header className="reports-deck-top">
        <p>Abi-Kasse · Stand {story.asOf}</p>
        <DialogCloseButton className="ui-btn" data-variant="ghost" aria-label="Präsentation beenden">
          <X aria-hidden="true" /> Beenden
        </DialogCloseButton>
      </header>

      <div
        className="reports-deck-stage"
        role="group"
        aria-roledescription="Folie"
        aria-label={`Folie ${Math.min(index, last) + 1} von ${slides.length}: ${slide.title}`}
        onPointerDown={(event) => { start.current = { x: event.clientX, y: event.clientY }; }}
        onPointerUp={(event) => {
          const from = start.current;
          start.current = null;
          if (!from) return;
          const dx = event.clientX - from.x;
          if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(event.clientY - from.y) * 1.5) go(dx < 0 ? 1 : -1);
        }}
      >
        <div className="reports-deck-slide" key={slide.key} aria-live="polite">
          <h2 className="reports-deck-title">{slide.title}</h2>
          {slide.render()}
        </div>
      </div>

      <footer className="reports-deck-nav">
        <Button onClick={() => go(-1)} disabled={index <= 0} aria-label="Vorige Folie"><ChevronLeft aria-hidden="true" /> Zurück</Button>
        <ol className="reports-deck-dots" aria-label="Folien">
          {slides.map((item, position) => (
            <li key={item.key}>
              <button type="button" aria-label={`Folie ${position + 1}: ${item.title}`} aria-current={position === index ? "step" : undefined} onClick={() => setIndex(position)} />
            </li>
          ))}
        </ol>
        <Button variant="primary" onClick={() => go(1)} disabled={index >= last} aria-label="Nächste Folie">Weiter <ChevronRight aria-hidden="true" /></Button>
      </footer>
    </Dialog>
  );
}

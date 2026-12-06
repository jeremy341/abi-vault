"use client";

import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Dialog, DialogCloseButton } from "@/components/ui/dialog";
import type { Story, StoryRow } from "@/features/reports/story";

/** One screen of the presentation. */
type Slide = { key: string; title: string; render: () => ReactNode };

const SWIPE_PX = 60;
/** Shades for the parts of one bar, from the biggest to the smallest. Each part is also named in the list beside it. */
const TONES = 6;

/** The place of an element in the entrance: the slide builds up from the top. */
const at = (step: number) => ({ "--i": step }) as CSSProperties;

/** Income, one row per source: the name and the amount large, then a bar as long as its share. */
function SourceRows({ rows }: { rows: ReadonlyArray<StoryRow> }) {
  return (
    <ul className="deck-rows" aria-label="Einnahmen nach Herkunft">
      {rows.map((row, index) => (
        <li key={row.name} style={at(index + 3)}>
          <b className="deck-row-name" title={row.name}>{row.name}</b>
          <span className="deck-row-amount">{row.amount}</span>
          <span className="deck-bar" role="img" aria-label={`${row.name}: ${row.share} Prozent`}><i style={{ width: `${row.share}%` }} /></span>
          <span className="deck-row-share">{row.share} %</span>
        </li>
      ))}
    </ul>
  );
}

/** Expenses as "of every 100 euros": one bar cut into parts, and under it each part with its figure first. */
function UseRows({ rows }: { rows: ReadonlyArray<StoryRow> }) {
  return (
    <>
      <div className="deck-stack" role="img" aria-label={`Von 100 Euro Ausgaben: ${rows.map((row) => `${row.name} ${row.share} Euro`).join(", ")}`} style={at(3)}>
        {rows.map((row, index) => (
          <span key={row.name} style={{ flexGrow: row.share, "--tone": index % TONES } as CSSProperties} data-empty={row.share === 0 ? "" : undefined} />
        ))}
      </div>
      <ul className="deck-rows" data-lead="share" aria-label="Ausgaben je 100 Euro">
        {rows.map((row, index) => (
          <li key={row.name} style={at(index + 4)}>
            <span className="deck-chip" style={{ "--tone": index % TONES } as CSSProperties} aria-hidden="true" />
            <span className="deck-row-big">{row.share} €</span>
            <span className="deck-row-text">
              <b title={row.name}>{row.name}</b>
              <span>{row.amount} insgesamt</span>
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}

function slidesFor(story: Story): Slide[] {
  if (story.empty) {
    return [{
      key: "empty",
      title: "Noch keine Buchungen",
      render: () => (
        <>
          <p className="deck-hero" data-size="text" style={at(1)}>Hier ist noch nichts gebucht.</p>
          <p className="deck-caption" style={at(2)}>{story.periodStart} gibt es noch keine Einnahmen oder Ausgaben. Sobald das Komitee welche erfasst, erscheinen sie hier.</p>
        </>
      ),
    }];
  }
  const slides: Slide[] = [{
    key: "total",
    title: "Unser Geld in Zahlen",
    render: () => (
      <>
        <p className="deck-sub" style={at(1)}>{story.periodStart}</p>
        <p className="deck-hero" data-tone={story.netTone} style={at(2)}>{story.netAmount}</p>
        <p className="deck-caption" data-tone={story.netTone} style={at(3)}>{story.netCaption}</p>
        <div className="deck-split" role="img" aria-label={`Von allem Geld waren ${story.incomeShare} Prozent Einnahmen und ${100 - story.incomeShare} Prozent Ausgaben`} style={at(4)}>
          <span data-part="in" style={{ flexGrow: story.incomeShare }} />
          <span data-part="out" style={{ flexGrow: 100 - story.incomeShare }} />
        </div>
        <dl className="deck-figures" style={at(5)}>
          <div><dt><i data-part="in" aria-hidden="true" />Eingenommen</dt><dd>{story.income}</dd></div>
          <div><dt><i data-part="out" aria-hidden="true" />Ausgegeben</dt><dd>{story.expense}</dd></div>
        </dl>
      </>
    ),
  }];
  if (story.sources) {
    const sources = story.sources;
    slides.push({
      key: "sources",
      title: "Woher kam das Geld?",
      render: () => sources.length
        ? (
          <>
            <p className="deck-sub" style={at(1)}>{story.periodStart}</p>
            <p className="deck-hero" data-size="m" style={at(2)}>{story.income}</p>
            <SourceRows rows={sources} />
          </>
        )
        : <p className="deck-hero" data-size="text" style={at(1)}>In diesem Zeitraum gab es keine Einnahmen.</p>,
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
            <p className="deck-sub" style={at(1)}>Von 100 € Ausgaben gingen:</p>
            <UseRows rows={uses} />
          </>
        )
        : <p className="deck-hero" data-size="text" style={at(1)}>In diesem Zeitraum gab es keine Ausgaben.</p>,
    });
  }
  if (story.goals.length) {
    const goals = story.goals;
    slides.push({
      key: "goals",
      title: "Unsere Ziele",
      render: () => (
        <ul className="deck-goals" data-count={goals.length === 1 ? "one" : "many"} aria-label="Sparziele">
          {goals.map((goal, index) => (
            <li key={goal.id} style={at(index + 1)}>
              <b className="deck-goal-name" title={goal.name}>{goal.name}</b>
              <span className="deck-goal-percent" data-done={goal.done ? "" : undefined}>{goal.percent} %</span>
              <span className="deck-bar" data-done={goal.done ? "" : undefined} role="img" aria-label={`${goal.name}: ${goal.percent} Prozent`}><i style={{ width: `${goal.percent}%` }} /></span>
              <span className="deck-goal-sub">{goal.saved} von {goal.target}{goal.done ? <em>Geschafft!</em> : null}</span>
            </li>
          ))}
        </ul>
      ),
    });
  }
  return slides;
}

/**
 * The Auswertung as a presentation for a class meeting or parents' evening: a dark stage with one idea per
 * screen, the one big figure first, and nothing but figures the whole class may see. It is only mounted
 * after a tap, so it adds nothing to the first render.
 */
export function ReportDeck({ story, onClose }: { story: Story; onClose: () => void }) {
  const slides = useMemo(() => slidesFor(story), [story]);
  const [index, setIndex] = useState(0);
  const start = useRef<{ x: number; y: number } | null>(null);
  const last = slides.length - 1;
  const position = Math.min(index, last);
  const slide = slides[position];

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
      <header className="deck-top">
        <p>Abi-Kasse · Stand {story.asOf}</p>
        {slides.length > 1 ? <span className="deck-count" aria-hidden="true">{position + 1} / {slides.length}</span> : null}
        <DialogCloseButton className="deck-close" aria-label="Präsentation beenden">
          <X aria-hidden="true" /> Beenden
        </DialogCloseButton>
      </header>

      <div
        className="deck-stage"
        role="group"
        aria-roledescription="Folie"
        aria-label={`Folie ${position + 1} von ${slides.length}: ${slide.title}`}
        onPointerDown={(event) => { start.current = { x: event.clientX, y: event.clientY }; }}
        onPointerUp={(event) => {
          const from = start.current;
          start.current = null;
          if (!from) return;
          const dx = event.clientX - from.x;
          if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(event.clientY - from.y) * 1.5) go(dx < 0 ? 1 : -1);
        }}
      >
        <section className="deck-slide" key={slide.key} aria-live="polite">
          <h2 className="deck-title" style={at(0)}>{slide.title}</h2>
          {slide.render()}
        </section>
      </div>

      {slides.length > 1 ? (
      <footer className="deck-nav">
        <ol className="deck-progress" aria-label="Folien">
          {slides.map((item, place) => (
            <li key={item.key}>
              <button type="button" aria-label={`Folie ${place + 1}: ${item.title}`} aria-current={place === position ? "step" : undefined} data-done={place <= position ? "" : undefined} onClick={() => setIndex(place)} />
            </li>
          ))}
        </ol>
        <div className="deck-buttons">
          <button type="button" className="deck-step" onClick={() => go(-1)} disabled={position <= 0} aria-label="Vorige Folie"><ChevronLeft aria-hidden="true" /></button>
          <button type="button" className="deck-step" data-primary="" onClick={() => go(1)} disabled={position >= last} aria-label="Nächste Folie"><ChevronRight aria-hidden="true" /></button>
        </div>
      </footer>
      ) : null}
    </Dialog>
  );
}

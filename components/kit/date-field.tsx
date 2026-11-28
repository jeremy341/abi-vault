"use client";

import { Popover } from "@base-ui/react/popover";
import { CalendarDays, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import { useRef, useState, type KeyboardEvent } from "react";
import { useDialogOverlayId } from "@/components/ui/dialog";
import { addDays, addMonths, clampIso, dateFieldText, monthGrid, parseIso, todayIso, typedDate, WEEKDAYS } from "@/lib/ui/calendar";

type DateFieldProps = {
  /** "yyyy-mm-dd", or "" for no date. */
  value: string;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
  /** Submits the ISO value with the surrounding form. */
  name?: string;
  disabled?: boolean;
  "aria-label"?: string;
};

const monthTitle = new Intl.DateTimeFormat("de-DE", { month: "long", year: "numeric", timeZone: "UTC" });
const dayTitle = new Intl.DateTimeFormat("de-DE", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const asDate = (iso: string) => new Date(`${iso}T00:00:00Z`);

/** A date that can be typed as TT.MM.JJJJ or picked from a calendar. */
export function DateField({ value, onChange, min, max, name, disabled, "aria-label": label }: DateFieldProps) {
  const dialogOwner = useDialogOverlayId();
  const [open, setOpen] = useState(false);
  /* What is being typed. Null means: show the chosen date. */
  const [draft, setDraft] = useState<string | null>(null);
  /* The day the keyboard is on; its month is the one on screen. */
  const [cursor, setCursor] = useState(() => value || todayIso());
  const grid = useRef<HTMLDivElement>(null);
  const today = todayIso();
  const allowed = (iso: string) => (!min || iso >= min) && (!max || iso <= max);
  const month = parseIso(cursor) ?? parseIso(today)!;
  const text = dateFieldText(draft, value, min, max);

  function type(next: string) {
    setDraft(next);
    /* An unfinished or impossible date counts as none, so it can never be saved by accident. */
    onChange(typedDate(next, min, max));
  }

  function pick(iso: string) {
    if (!allowed(iso)) return;
    setDraft(null);
    onChange(iso);
    setOpen(false);
  }

  function openChange(next: boolean) {
    if (next) setCursor(clampIso(value || todayIso(), min, max));
    setOpen(next);
  }

  function move(next: string) {
    const target = clampIso(next, min, max);
    setCursor(target);
    /* Focus follows after the new month has been drawn. */
    requestAnimationFrame(() => grid.current?.querySelector<HTMLButtonElement>(`[data-iso="${target}"]`)?.focus());
  }

  function onKeys(event: KeyboardEvent) {
    const steps: Record<string, () => string> = {
      ArrowLeft: () => addDays(cursor, -1),
      ArrowRight: () => addDays(cursor, 1),
      ArrowUp: () => addDays(cursor, -7),
      ArrowDown: () => addDays(cursor, 7),
      PageUp: () => addMonths(cursor, event.shiftKey ? -12 : -1),
      PageDown: () => addMonths(cursor, event.shiftKey ? 12 : 1),
    };
    const step = steps[event.key];
    if (!step) return;
    event.preventDefault();
    move(step());
  }

  const jump = (months: number) => setCursor(clampIso(addMonths(cursor, months), min, max));

  return (
    <span className="ui-input-wrap ui-date-field">
      <input
        className="ui-input"
        inputMode="numeric"
        autoComplete="off"
        placeholder="TT.MM.JJJJ"
        value={text}
        disabled={disabled}
        aria-label={label}
        aria-invalid={text.trim() !== "" && !value ? true : undefined}
        onChange={(event) => type(event.target.value)}
        onBlur={() => { if (value) setDraft(null); }}
      />
      {name ? <input type="hidden" name={name} value={value} /> : null}
      <Popover.Root open={open} onOpenChange={openChange} modal={false}>
        <Popover.Trigger className="ui-date-trigger" disabled={disabled} aria-label="Kalender öffnen">
          <CalendarDays aria-hidden="true" />
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner className="ui-popup-position" side="bottom" align="end" sideOffset={8}>
            <Popover.Popup
              className="ui-popup ui-calendar"
              aria-label={label ? `Kalender – ${label}` : "Kalender"}
              aria-modal={false}
              data-dialog-owner={dialogOwner ?? undefined}
              initialFocus={() => grid.current?.querySelector<HTMLButtonElement>('[tabindex="0"]') ?? true}
            >
              <div className="ui-calendar-head">
                <button type="button" onClick={() => jump(-12)} aria-label="Voriges Jahr"><ChevronsLeft aria-hidden="true" /></button>
                <button type="button" onClick={() => jump(-1)} aria-label="Voriger Monat"><ChevronLeft aria-hidden="true" /></button>
                <b aria-live="polite">{monthTitle.format(asDate(cursor))}</b>
                <button type="button" onClick={() => jump(1)} aria-label="Nächster Monat"><ChevronRight aria-hidden="true" /></button>
                <button type="button" onClick={() => jump(12)} aria-label="Nächstes Jahr"><ChevronsRight aria-hidden="true" /></button>
              </div>
              <div ref={grid} className="ui-calendar-grid" onKeyDown={onKeys}>
                {WEEKDAYS.map(([short, long]) => <abbr key={short} title={long}>{short}</abbr>)}
                {monthGrid(month.year, month.month).flat().map((day) => (
                  <button
                    type="button"
                    key={day.iso}
                    data-iso={day.iso}
                    data-outside={!day.inMonth || undefined}
                    data-today={day.iso === today || undefined}
                    aria-pressed={day.iso === value}
                    aria-current={day.iso === today ? "date" : undefined}
                    aria-label={dayTitle.format(asDate(day.iso))}
                    tabIndex={day.iso === cursor ? 0 : -1}
                    disabled={!allowed(day.iso)}
                    onClick={() => pick(day.iso)}
                  >
                    {day.day}
                  </button>
                ))}
              </div>
              <div className="ui-calendar-foot">
                <button type="button" onClick={() => { setDraft(null); onChange(""); setOpen(false); }} disabled={!value && !draft}>Löschen</button>
                <button type="button" onClick={() => pick(today)} disabled={!allowed(today)}>Heute</button>
              </div>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    </span>
  );
}

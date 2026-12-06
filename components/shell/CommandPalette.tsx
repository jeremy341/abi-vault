"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { CornerDownLeft, Search, X } from "lucide-react";
import { Dialog, DialogCloseButton } from "@/components/ui/dialog";
import { searchCommands, type Command } from "./commands";

/** Safari lays the soft keyboard over the page. This keeps the last results reachable above it. */
function useKeyboardInset() {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const measure = () => setInset(Math.abs(viewport.scale - 1) < 0.01 ? Math.max(0, Math.round(window.innerHeight - viewport.height)) : 0);
    viewport.addEventListener("resize", measure);
    return () => viewport.removeEventListener("resize", measure);
  }, []);
  return inset;
}

export default function CommandPalette({ commands, onClose, onRun }: { commands: Command[]; onClose: () => void; onRun: (command: Command) => void }) {
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const listId = useId();
  const list = useRef<HTMLDivElement>(null);
  const inset = useKeyboardInset();
  const results = useMemo(() => searchCommands(commands, query), [commands, query]);
  const active = Math.min(index, results.length - 1);
  const optionId = (position: number) => `${listId}-${position}`;
  const groups = [...new Set(results.map((command) => command.group))];

  function move(next: number) {
    if (!results.length) return;
    const position = (next + results.length) % results.length;
    setIndex(position);
    document.getElementById(optionId(position))?.scrollIntoView({ block: "nearest" });
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") move(active + 1);
    else if (event.key === "ArrowUp") move(active - 1);
    else if (event.key === "Enter" && !event.nativeEvent.isComposing) {
      if (results[active]) onRun(results[active]);
    } else return;
    event.preventDefault();
  }

  return (
    <Dialog label="Schnellsuche" onClose={onClose} dialogClassName="shell-palette" overlayClassName="shell-palette-overlay">
      <div className="shell-palette-head">
        <span className="ui-input-wrap">
          <Search aria-hidden="true" />
          <input
            className="ui-input"
            type="text"
            role="combobox"
            aria-label="Seiten und Aktionen suchen"
            aria-expanded="true"
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={results.length ? optionId(active) : undefined}
            placeholder="Seite oder Aktion suchen …"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setIndex(0);
              list.current?.scrollTo({ top: 0 });
            }}
            onKeyDown={onKeyDown}
          />
        </span>
        <DialogCloseButton className="ui-btn" data-variant="ghost" data-size="md" data-icon="true" aria-label="Suche schließen">
          <X aria-hidden="true" />
        </DialogCloseButton>
      </div>
      <div ref={list} className="shell-palette-body" style={inset ? { paddingBottom: inset } : undefined}>
        <div id={listId} role="listbox" aria-label="Treffer">
          {groups.map((group) => (
            <div key={group} role="group" aria-label={group}>
              <p className="shell-palette-group" aria-hidden="true">{group}</p>
              {results.map((command, position) => {
                if (command.group !== group) return null;
                const Icon = command.icon;
                return (
                  <button
                    key={command.id}
                    id={optionId(position)}
                    type="button"
                    role="option"
                    tabIndex={-1}
                    aria-selected={position === active}
                    className="shell-palette-option"
                    onPointerMove={(event) => { if (event.pointerType === "mouse" && position !== active) setIndex(position); }}
                    onClick={() => onRun(command)}
                  >
                    <Icon aria-hidden="true" />
                    <span className="shell-palette-label">{command.label}</span>
                    {command.detail ? <span className="shell-palette-detail">{command.detail}</span> : null}
                    <CornerDownLeft className="shell-palette-enter" aria-hidden="true" />
                  </button>
                );
              })}
            </div>
          ))}
        </div>
        {results.length ? null : <p className="shell-palette-empty" role="status">Nichts gefunden für „{query.trim()}“.</p>}
      </div>
    </Dialog>
  );
}

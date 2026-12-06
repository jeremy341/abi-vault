"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { CornerDownLeft, Search, X } from "lucide-react";
import { Dialog, DialogCloseButton } from "@/components/ui/dialog";
import { formatEuro } from "@/lib/ledger/format";
import { searchCommands, type Command } from "./commands";
import { dataGroups } from "./search/entries";
import { useDataSearch } from "./search/use-data-search";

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
  const { enabled, response } = useDataSearch(query, list);
  const found = dataGroups(response?.groups ?? []);
  const options = [...results, ...found.flatMap((group) => group.entries.map(({ command }) => command))];
  const active = Math.min(index, options.length - 1);
  const selected = options[active];
  const optionId = (command: Command) => `${listId}-${command.id}`;
  const groups = [...new Set(results.map((command) => command.group))];

  function move(next: number) {
    if (!options.length) return;
    const position = (next + options.length) % options.length;
    setIndex(position);
    document.getElementById(optionId(options[position]))?.scrollIntoView({ block: "nearest" });
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "ArrowDown") move(active + 1);
    else if (event.key === "ArrowUp") move(active - 1);
    else if (event.key === "Enter") {
      if (selected) onRun(selected);
    } else return;
    event.preventDefault();
  }

  function option(command: Command, hit?: { detail?: string; amountMinor?: string; date?: string }) {
    const Icon = command.icon;
    const isSelected = command === selected;
    return (
      <button
        key={command.id}
        id={optionId(command)}
        type="button"
        role="option"
        tabIndex={-1}
        aria-selected={isSelected}
        className="shell-palette-option"
        onPointerMove={(event) => {
          if (event.pointerType === "mouse" && !isSelected) setIndex(options.indexOf(command));
        }}
        onClick={() => onRun(command)}
      >
        <Icon aria-hidden="true" />
        {hit ? (
          <span className="shell-palette-hit-text">
            <span className="shell-palette-label">{command.label}</span>
            {hit.detail || hit.amountMinor !== undefined || hit.date ? (
              <span className="shell-palette-hit-meta">
                {hit.detail ? <span>{hit.detail}</span> : null}
                {hit.date ? <time dateTime={hit.date}>{hit.date.split("-").reverse().join(".")}</time> : null}
                {hit.amountMinor !== undefined ? (
                  <span className="shell-palette-hit-amount" data-money="">{formatEuro(hit.amountMinor)}</span>
                ) : null}
              </span>
            ) : null}
          </span>
        ) : (
          <>
            <span className="shell-palette-label">{command.label}</span>
            {command.detail ? <span className="shell-palette-detail">{command.detail}</span> : null}
          </>
        )}
        <CornerDownLeft className="shell-palette-enter" aria-hidden="true" />
      </button>
    );
  }

  const searchStatus = !enabled
    ? (options.length ? "" : "Nichts gefunden")
    : !response
      ? "Wird gesucht …"
      : response.failed
        ? (found.length ? "Ein Teil der Suche ist fehlgeschlagen. Tippe erneut, um weiterzusuchen." : "Die Suche ist fehlgeschlagen. Tippe erneut, um es noch einmal zu versuchen.")
        : !found.length ? "Nichts gefunden" : "";

  return (
    <Dialog label="Schnellsuche" onClose={onClose} dialogClassName="shell-palette" overlayClassName="shell-palette-overlay">
      <div className="shell-palette-head">
        <span className="ui-input-wrap">
          <Search aria-hidden="true" />
          <input
            className="ui-input"
            type="text"
            role="combobox"
            aria-label="Schnellsuche"
            aria-expanded="true"
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={selected ? optionId(selected) : undefined}
            placeholder="Suchen …"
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
              {results.filter((command) => command.group === group).map((command) => option(command))}
            </div>
          ))}
          {enabled ? (
            <div className="shell-palette-found" role="presentation">
              <p className="shell-palette-group shell-palette-found-title" aria-hidden="true">Gefunden</p>
              {found.map((group) => (
                <div key={group.label} role="group" aria-label={group.label}>
                  <p className="shell-palette-group" aria-hidden="true">{group.label}</p>
                  {group.entries.map(({ command, ...hit }) => option(command, hit))}
                </div>
              ))}
            </div>
          ) : null}
        </div>
        <div role="status" aria-atomic="true">
          {searchStatus ? <p className="shell-palette-search-status">{searchStatus}</p> : null}
        </div>
      </div>
    </Dialog>
  );
}

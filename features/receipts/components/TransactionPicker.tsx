"use client";

import { Check, ChevronsUpDown, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { getTransactionPageForCurrentOrganization, type TransactionListItem } from "@/features/finance/actions/queries";
import { searchedAmount } from "@/features/finance/transactions/ledger";
import { formatEuro } from "@/lib/ledger/format";

export type TransactionChoice = { id: string; label: string } | null;

const SHOWN = 30;

/** Picks the booking a receipt belongs to. It searches the ledger as you type, and loads nothing until opened. */
export function TransactionPicker({ value, onChange }: { value: TransactionChoice; onChange: (next: TransactionChoice) => void }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [result, setResult] = useState<{ search: string; items: TransactionListItem[]; total: number } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const searchInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    const timer = window.setTimeout(() => {
      const amount = searchedAmount(search);
      getTransactionPageForCurrentOrganization({ page: 1, pageSize: SHOWN, query: amount ? "" : search, minAmount: amount ?? "", maxAmount: amount ?? "" })
        .then((page) => {
          if (!active) return;
          if (!page.ok) return setFailed(search);
          setFailed(null);
          setResult({ search, items: page.items, total: page.totalCount });
        })
        .catch(() => { if (active) setFailed(search); });
    }, search ? 250 : 0);
    return () => { active = false; window.clearTimeout(timer); };
  }, [open, search]);

  function choose(next: TransactionChoice) {
    onChange(next);
    setSearch("");
    setOpen(false);
  }

  const searching = failed !== search && result?.search !== search;

  return (
    <div className="ui-field">
      <span className="ui-label">Transaktion zuordnen</span>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger render={<button type="button" className="ui-input ui-combobox-trigger" aria-expanded={open} aria-label="Transaktion auswählen" />}>
          <span>{value?.label ?? "Ohne Zuordnung"}</span>
          <ChevronsUpDown aria-hidden="true" />
        </PopoverTrigger>
        <PopoverContent align="start" side="bottom" sideOffset={6} collisionAvoidance={{ side: "shift", align: "shift", fallbackAxisSide: "none" }} className="ui-combobox finance-transaction-picker" aria-label="Transaktion auswählen" initialFocus={searchInput}>
          <label className="ui-input-wrap">
            <Search aria-hidden="true" />
            <input ref={searchInput} className="ui-input" aria-label="Transaktionen durchsuchen" placeholder="Name, Datum oder Betrag suchen …" value={search} onChange={(event) => setSearch(event.target.value)} />
          </label>
          <div className="ui-combobox-list" role="listbox" aria-label="Verfügbare Transaktionen">
            <button type="button" role="option" aria-selected={!value} className="ui-menu-item ui-combobox-option" onClick={() => choose(null)}>
              <span className="ui-row-text"><span className="ui-row-title">Ohne Zuordnung</span><span className="ui-row-sub">Beleg später zuordnen</span></span>
              {!value ? <Check aria-hidden="true" /> : null}
            </button>
            {result?.items.map((item) => (
              <button key={item.id} type="button" role="option" aria-selected={item.id === value?.id} className="ui-menu-item ui-combobox-option" onClick={() => choose({ id: item.id, label: item.title })}>
                <span className="ui-row-text">
                  <span className="ui-row-title">{item.title}</span>
                  <span className="ui-row-sub">{item.date.split("-").reverse().join(".")}{item.receiptMissing ? " · Beleg fehlt" : ""}</span>
                </span>
                <span className="ui-amount">{formatEuro(item.amountMinor, { sign: "always" })}</span>
                {item.id === value?.id ? <Check aria-hidden="true" /> : null}
              </button>
            ))}
            {failed === search ? <p className="ui-combobox-empty" role="alert">Die Transaktionen konnten nicht geladen werden.</p>
              : searching ? <p className="ui-combobox-empty" role="status">Wird gesucht …</p>
                : result && !result.items.length ? <p className="ui-combobox-empty">Keine passende Transaktion gefunden.</p>
                  : result && result.total > result.items.length ? <p className="ui-combobox-empty">{result.total - result.items.length} weitere. Suche genauer.</p> : null}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}

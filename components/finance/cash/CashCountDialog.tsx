"use client";

import { useEffect, useRef, useState } from "react";
import { Alert, Button, Field, ModalBody, ModalCancel, ModalFooter, ModalHeader, Stepper, Tabs } from "@/components/kit";
import { Dialog } from "@/components/ui/dialog";
import { recordCashCount } from "@/features/finance/actions/cash-counts";
import {
  CASH_DENOMINATIONS,
  calculateCashDenominationMinor,
  composeCountNote,
  countCashPieces,
  formatCountInput,
  parseCashCountDraft,
  piecesOf,
} from "@/lib/finance/cash-count";
import { parseEuroToMinor } from "@/lib/finance/money";
import { formatEuro } from "@/lib/ledger/format";

type Mode = "pieces" | "total";

const GROUPS = [
  { kind: "note", title: "Scheine" },
  { kind: "coin", title: "Münzen" },
] as const;

/* A count takes minutes with the box open, so a closed sheet or a reloaded tab must not lose it. */
function readDraft(key: string) {
  try {
    return parseCashCountDraft(window.sessionStorage.getItem(key));
  } catch {
    return null;
  }
}

function writeDraft(key: string, value: string | null) {
  try {
    if (value === null) window.sessionStorage.removeItem(key);
    else window.sessionStorage.setItem(key, value);
  } catch {
    /* Private windows may refuse storage; the count then lives only in this dialog. */
  }
}

export function CashCountDialog({
  wallet,
  draftScope,
  onClose,
  onSaved,
}: {
  wallet: { id: string; name: string; balanceMinor: string };
  draftScope: string;
  onClose: () => void;
  onSaved: (countId: string) => Promise<void>;
}) {
  const draftKey = `abi-cash-count:${draftScope}:${wallet.id}`;
  const [draft] = useState(() => readDraft(draftKey));
  const [mode, setMode] = useState<Mode>("pieces");
  const [counts, setCounts] = useState<Record<string, number>>(draft?.counts ?? {});
  const [total, setTotal] = useState("");
  const [auditor, setAuditor] = useState("");
  const [note, setNote] = useState(draft?.note ?? "");
  const [keepBreakdown, setKeepBreakdown] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const idempotencyKey = useRef<string | null>(null);

  const pieces = countCashPieces(counts);

  /* A retry of the same count must not store it twice; a changed count is a new one. */
  useEffect(() => {
    idempotencyKey.current = null;
  }, [counts, total, mode]);

  useEffect(() => {
    writeDraft(draftKey, pieces || note ? JSON.stringify({ counts, note }) : null);
  }, [counts, note, pieces, draftKey]);

  let counted: bigint | null = null;
  if (mode === "pieces") {
    counted = pieces ? BigInt(calculateCashDenominationMinor(counts)) : null;
  } else if (total.trim()) {
    try {
      counted = parseEuroToMinor(total);
    } catch {
      counted = null;
    }
  }
  const difference = counted === null ? null : counted - BigInt(wallet.balanceMinor);

  function changeMode(next: Mode) {
    /* What was counted piece by piece carries over, so the total never has to be retyped. */
    if (next === "total" && pieces) setTotal(formatCountInput(calculateCashDenominationMinor(counts)));
    setMode(next);
    setError("");
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    if (counted === null) {
      setError(mode === "pieces" ? "Zähle mindestens einen Schein oder eine Münze. Eine leere Kasse trägst du als Gesamtbetrag 0,00 ein." : "Bitte einen gültigen Zählbetrag eingeben.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      idempotencyKey.current ??= `count-${wallet.id}-${crypto.randomUUID()}`;
      const result = await recordCashCount({
        walletId: wallet.id,
        countedAmount: formatCountInput(counted),
        auditor: auditor.trim() || undefined,
        note: composeCountNote(note, mode === "pieces" && keepBreakdown ? counts : null) || undefined,
        idempotencyKey: idempotencyKey.current,
      });
      if (!result.ok) {
        setError("Der Kassensturz konnte nicht gespeichert werden.");
        setSaving(false);
        return;
      }
      writeDraft(draftKey, null);
      await onSaved(result.id);
    } catch {
      setError("Der Kassensturz konnte nicht gespeichert werden.");
      setSaving(false);
    }
  }

  return (
    <Dialog label="Kassenzählung durchführen" size="lg" onClose={() => { if (!saving) onClose(); }}>
      <ModalHeader title="Kasse zählen" description={`${wallet.name} · Soll ${formatEuro(wallet.balanceMinor)}`} closeDisabled={saving} />
      <form onSubmit={save} noValidate>
        <ModalBody className="ui-form">
          <Tabs
            label="Zählmethode"
            value={mode}
            onChange={changeMode}
            items={[
              { value: "pieces", label: "Scheine & Münzen" },
              { value: "total", label: "Gesamtbetrag" },
            ]}
          />
          {mode === "pieces" ? (
            <>
              {draft && pieces ? <p className="ui-muted cash-sheet-restored">Deine angefangene Zählung ist noch da.</p> : null}
              <div className="cash-sheet">
                {GROUPS.map((group) => (
                  <div className="cash-sheet-group" role="group" aria-label={group.title} key={group.kind}>
                    <h3>{group.title}</h3>
                    {CASH_DENOMINATIONS.filter((item) => item.kind === group.kind).map((item) => {
                      const amount = piecesOf(counts, item.cents);
                      return (
                        /* Not a Field: a label around buttons would press the first one when tapped. */
                        <div className="cash-sheet-row" key={item.cents} data-counted={amount > 0 || undefined}>
                          <span aria-hidden="true">{item.label}</span>
                          <Stepper
                            label={item.label}
                            name={`denomination-${item.cents}`}
                            value={amount}
                            onChange={(next) => {
                              setCounts((current) => ({ ...current, [String(item.cents)]: next }));
                              setError("");
                            }}
                          />
                          <output aria-label={`Summe ${item.label}`}>{amount ? formatEuro(item.cents * amount) : "–"}</output>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
              <div className="cash-sheet-options">
                <label className="cash-sheet-check">
                  <input type="checkbox" checked={keepBreakdown} onChange={(event) => setKeepBreakdown(event.target.checked)} />
                  <span>Stückelung im Prüfprotokoll festhalten</span>
                </label>
                {pieces ? <Button variant="ghost" size="sm" onClick={() => setCounts({})} disabled={saving}>Zählung leeren</Button> : null}
              </div>
            </>
          ) : (
            <Field label="Gezählter Betrag">
              <span className="ui-input-wrap">
                <input
                  className="ui-input"
                  data-size="xl"
                  name="countedAmount"
                  inputMode="decimal"
                  autoComplete="off"
                  aria-invalid={Boolean(error) || undefined}
                  value={total}
                  onChange={(event) => { setTotal(event.target.value); setError(""); }}
                  placeholder="0,00"
                />
                <span className="ui-input-suffix" aria-hidden="true">€</span>
              </span>
            </Field>
          )}

          <div className="ui-field-grid">
            <Field label="Gezählt von (optional)">
              <input className="ui-input" name="auditor" autoComplete="off" maxLength={160} value={auditor} onChange={(event) => setAuditor(event.target.value)} placeholder="Name" />
            </Field>
            <Field label="Notiz oder Anlass">
              <input className="ui-input" name="countNote" autoComplete="off" maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} placeholder="z. B. Kuchenverkauf" />
            </Field>
          </div>
          {error ? <Alert tone="danger">{error}</Alert> : null}
        </ModalBody>
        {/* Outside the scrolling body: the running total stays in sight while counting. */}
        <div className="cash-sheet-total">
          <div className="ui-count-result" aria-live="polite" aria-label="Zählvorschau">
            <span><small>Gezählt</small><b>{counted === null ? "–" : formatEuro(counted)}</b></span>
            <span data-tone={difference === null ? undefined : difference === BigInt(0) ? "success" : "danger"}>
              <small>{difference === null ? "Differenz" : difference === BigInt(0) ? "Stimmt" : difference > BigInt(0) ? "Zu viel in der Kasse" : "Es fehlt"}</small>
              <b>{difference === null ? "–" : formatEuro(difference, { sign: "always" })}</b>
            </span>
          </div>
        </div>
        <ModalFooter>
          <ModalCancel disabled={saving} />
          <Button type="submit" variant="primary" disabled={saving} aria-busy={saving}>
            {saving ? "Wird gespeichert …" : "Kassensturz speichern"}
          </Button>
        </ModalFooter>
      </form>
    </Dialog>
  );
}

"use client";

import { Minus, Plus } from "lucide-react";

/** A whole number from zero up, with buttons big enough to count notes and coins on a phone. */
export function Stepper({ value, onChange, label, name, max = 9999 }: { value: number; onChange: (value: number) => void; label: string; name?: string; max?: number }) {
  const set = (next: number) => onChange(Math.max(0, Math.min(max, next)));
  return (
    <span className="ui-stepper">
      <button type="button" onClick={() => set(value - 1)} disabled={value <= 0} aria-label={`${label}: eins weniger`}><Minus aria-hidden="true" /></button>
      <input
        name={name}
        inputMode="numeric"
        autoComplete="off"
        aria-label={`${label}: Anzahl`}
        placeholder="0"
        value={value || ""}
        onChange={(event) => set(Number.parseInt(event.target.value.replace(/\D/g, ""), 10) || 0)}
      />
      <button type="button" onClick={() => set(value + 1)} disabled={value >= max} aria-label={`${label}: eins mehr`}><Plus aria-hidden="true" /></button>
    </span>
  );
}

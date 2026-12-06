"use client";

import { useId, useState, type ComponentProps, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Badge, Button, Card } from "@/components/kit";

/*
 * The small parts of the Einstellungen page: one card per group, one row per setting,
 * and the save bar that only shows up when something changed. Styles: app/styles/ux-settings.css.
 */

/** A titled group. All its rows sit in this one card, separated by hairlines. */
export function SettingGroup({ title, description, actions, children }: { title: string; description?: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <Card title={title} description={description} actions={actions}>
      <div className="set-rows">{children}</div>
    </Card>
  );
}

type RowProps = {
  label: ReactNode;
  /** Id of the control the label belongs to. Leave out when the row holds several controls. */
  labelFor?: string;
  /** One short line under the label. */
  hint?: ReactNode;
  /** A small marker, for example "Empfohlen: 7 Tage". */
  marker?: ReactNode;
  /** Longer explanation, example and "Betrifft". Folded until someone asks for it. */
  more?: ReactNode;
  error?: ReactNode;
  /** A row that holds only a switch keeps it on the right, also on a phone. */
  inline?: boolean;
  children: ReactNode;
};

/** The label and its short hint on the left, the control on the right (under the label on a phone). */
export function SettingRow({ label, labelFor, hint, marker, more, error, inline, children }: RowProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  return (
    <div className="set-row" data-inline={inline || undefined}>
      <div className="set-copy">
        <div className="set-label">
          {labelFor ? <label htmlFor={labelFor}>{label}</label> : <span id={`${id}-label`}>{label}</span>}
          {marker ? <Badge>{marker}</Badge> : null}
        </div>
        {hint || more ? (
          <p className="set-hint">
            {hint}
            {more ? (
              <>
                {hint ? " " : null}
                <button type="button" className="set-more" aria-expanded={open} aria-controls={`${id}-more`} aria-label={`${open ? "Weniger" : "Mehr dazu"}: ${typeof label === "string" ? label : "diese Einstellung"}`} onClick={() => setOpen((value) => !value)}>
                  {open ? "Weniger" : "Mehr dazu"}
                </button>
              </>
            ) : null}
          </p>
        ) : null}
      </div>
      <div className="set-control" role="group" aria-labelledby={labelFor ? undefined : `${id}-label`}>{children}</div>
      {error ? <p className="ui-error-text set-error" role="alert">{error}</p> : null}
      {more && open ? <div className="set-panel" id={`${id}-more`}>{more}</div> : null}
    </div>
  );
}

/** A value shown as plain text, for people who may look but not change. */
export function SettingValue({ children }: { children: ReactNode }) {
  return <span className="set-value">{children}</span>;
}

/** A switch with a hit area of at least 44 px. The label text of the row is its name for screen readers. */
export function SettingSwitch({ label, checked, disabled, onChange, ...props }: { label: string; checked: boolean; disabled?: boolean; onChange: (value: boolean) => void } & Omit<ComponentProps<"input">, "onChange" | "checked" | "type" | "role" | "className" | "aria-label">) {
  return (
    <label className="set-switch">
      <input {...props} type="checkbox" role="switch" className="ui-switch" aria-label={label} checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} />
    </label>
  );
}

/** A number field with its unit written inside the field ("€", "Tage"). */
export function UnitInput({ unit, width = "amount", ...props }: { unit: string; width?: "amount" | "days" } & ComponentProps<"input">) {
  return (
    <span className="ui-input-wrap set-unit" data-width={width}>
      <input {...props} className="ui-input ui-input-on-card" />
      <span className="ui-input-suffix" aria-hidden="true">{unit}</span>
    </span>
  );
}

/**
 * The bar that stays at the bottom while something is unsaved. It is drawn into `slot`, a container of
 * the page, so several bars stack instead of covering each other. Nothing is drawn while `open` is false.
 */
export function SaveBar({ slot, open, label, form, saving, saveDisabled, saveLabel = "Änderungen speichern", onDiscard, children }: {
  slot: HTMLElement | null;
  open: boolean;
  label: string;
  /** The id of the form this bar saves. */
  form: string;
  saving: boolean;
  saveDisabled?: boolean;
  saveLabel?: string;
  /** Left out for a bar that only shows a message (after saving). */
  onDiscard?: () => void;
  children: ReactNode;
}) {
  if (!slot || !open) return null;
  return createPortal(
    <div className="set-bar" role="group" aria-label={label}>
      <div className="set-bar-info">{children}</div>
      {onDiscard ? (
        <div className="set-bar-actions">
          <Button variant="secondary" disabled={saving} onClick={onDiscard}>Verwerfen</Button>
          <Button type="submit" form={form} variant="primary" disabled={saving || saveDisabled} aria-busy={saving}>
            {saving ? "Wird gespeichert …" : saveLabel}
          </Button>
        </div>
      ) : null}
    </div>,
    slot,
  );
}

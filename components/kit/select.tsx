"use client";

import { Combobox } from "@base-ui/react/combobox";
import { Select as SelectPrimitive } from "@base-ui/react/select";
import { Check, ChevronsUpDown, Search } from "lucide-react";
import { createContext, useContext, type ReactNode } from "react";
import { useDialogOverlayId } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export type Option<T extends string = string> = { value: T; label: string };

const SelectFieldLabel = createContext<string | undefined>(undefined);

export function SelectFieldLabelProvider({ id, children }: { id: string; children: ReactNode }) {
  return <SelectFieldLabel.Provider value={id}>{children}</SelectFieldLabel.Provider>;
}

type SelectProps<T extends string> = {
  value: T | "";
  onChange: (value: T) => void;
  options: ReadonlyArray<Option<T>>;
  /** Shown while nothing is chosen. */
  placeholder?: string;
  disabled?: boolean;
  /** Needed only when the control is not inside a Field. */
  "aria-label"?: string;
  /** "hero" is the small control inside the dark block. */
  variant?: "field" | "hero" | "toolbar";
  className?: string;
};

/** One choice from a short list. For long lists use SearchSelect. */
export function Select<T extends string>({ value, onChange, options, placeholder = "Bitte auswählen", disabled, variant = "field", className, "aria-label": label }: SelectProps<T>) {
  const dialogOwner = useDialogOverlayId();
  const fieldLabel = useContext(SelectFieldLabel);
  const labelId = label ? undefined : fieldLabel;
  const accessibleLabel = label ?? (labelId ? undefined : placeholder);

  return (
    <SelectPrimitive.Root
      items={options as Option<T>[]}
      value={value === "" ? null : value}
      onValueChange={(next) => { if (next !== null) onChange(next as T); }}
      disabled={disabled}
    >
      <SelectPrimitive.Trigger className={cn("ui-input ui-select", className)} data-variant={variant} aria-label={accessibleLabel} aria-labelledby={labelId}>
        <SelectPrimitive.Value className="ui-select-value" placeholder={placeholder} />
        <SelectPrimitive.Icon className="ui-select-icon"><ChevronsUpDown aria-hidden="true" /></SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Positioner className="ui-popup-position" sideOffset={6} alignItemWithTrigger={false}>
          <SelectPrimitive.Popup className="ui-popup ui-options" data-dialog-owner={dialogOwner ?? undefined} aria-label={accessibleLabel} aria-labelledby={labelId}>
            {options.map((option) => (
              <SelectPrimitive.Item key={option.value} value={option.value} className="ui-option">
                <SelectPrimitive.ItemText>{option.label}</SelectPrimitive.ItemText>
                <SelectPrimitive.ItemIndicator className="ui-option-check"><Check aria-hidden="true" /></SelectPrimitive.ItemIndicator>
              </SelectPrimitive.Item>
            ))}
          </SelectPrimitive.Popup>
        </SelectPrimitive.Positioner>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}

/* Long lists stay quick because only this many matches are drawn. */
const MATCH_LIMIT = 60;

/** One choice from a long list: type to narrow it down. */
export function SearchSelect<T extends string>({ value, onChange, options, placeholder = "Suchen …", disabled, emptyText = "Nichts gefunden.", "aria-label": label }: Omit<SelectProps<T>, "variant" | "className"> & { emptyText?: string }) {
  const dialogOwner = useDialogOverlayId();
  const fieldLabel = useContext(SelectFieldLabel);
  const labelId = label ? undefined : fieldLabel;
  const accessibleLabel = label ?? (labelId ? undefined : placeholder);
  const selected = options.find((option) => option.value === value) ?? null;
  return (
    <Combobox.Root
      items={options as Option<T>[]}
      value={selected}
      onValueChange={(next: Option<T> | null) => onChange((next?.value ?? "") as T)}
      isItemEqualToValue={(item: Option<T>, current: Option<T>) => item.value === current.value}
      limit={MATCH_LIMIT}
      autoHighlight
      disabled={disabled}
    >
      <span className="ui-input-wrap">
        <Search aria-hidden="true" />
        <Combobox.Input className="ui-input" placeholder={placeholder} aria-label={accessibleLabel} aria-labelledby={labelId} />
      </span>
      <Combobox.Portal>
        <Combobox.Positioner className="ui-popup-position" sideOffset={6}>
          <Combobox.Popup className="ui-search-select-popup" aria-label={accessibleLabel} aria-labelledby={labelId} data-dialog-owner={dialogOwner ?? undefined}>
            <Combobox.Empty className="ui-options-empty">{emptyText}</Combobox.Empty>
            <Combobox.List aria-label={accessibleLabel} aria-labelledby={labelId}>
              {(option: Option<T>) => (
                <Combobox.Item key={option.value} value={option} className="ui-option">
                  <span>{option.label}</span>
                  <Combobox.ItemIndicator className="ui-option-check"><Check aria-hidden="true" /></Combobox.ItemIndicator>
                </Combobox.Item>
              )}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  );
}

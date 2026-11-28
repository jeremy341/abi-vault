"use client";

import AccountCard, { type AccountCardDetails } from "@/components/dashboard/AccountCard";
import { Field } from "@/components/kit";
import { filterLetters, previewCardNumber } from "@/lib/card-format";

/* The preview, colour picker and four fields shared by "add" and "edit" cash register. */

export const cardColors = [
  { name: "Schwarz", value: "#111114" },
  { name: "Graphit", value: "#3b3b40" },
  { name: "Weiß", value: "#e9e9e7" },
  { name: "Waldgrün", value: "#25453b" },
  { name: "Burgunder", value: "#542f38" },
  { name: "Navy", value: "#26364d" },
  { name: "Sand", value: "#9a8d78" },
  { name: "Terrakotta", value: "#8b5142" },
];

export type CardFormValues = Omit<AccountCardDetails, "color">;
export type CardFormErrors = Partial<Record<keyof CardFormValues, string>>;

export function formatCardNumber(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 16);
  return digits.match(/.{1,4}/g)?.join(" ") ?? "";
}

export function formatExpiry(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 4);
  return digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits;
}

export function CardForm({
  values,
  errors,
  color,
  nameLimit,
  fallbackName,
  onColor,
  onValue,
  onExpiry,
}: {
  values: CardFormValues;
  errors: CardFormErrors;
  color: string;
  nameLimit: number;
  fallbackName: string;
  onColor: (color: string) => void;
  onValue: (field: keyof CardFormValues, value: string) => void;
  onExpiry: (value: string) => void;
}) {
  const selectedColorName = cardColors.find((option) => option.value === color)?.name ?? "Unbekannt";

  return (
    <>
      <div className="ui-card-stage" aria-label="Kartenvorschau">
        <AccountCard
          cardColor={color}
          details={{
            ...values,
            accountName: values.accountName || fallbackName,
            cardNumber: values.cardNumber || previewCardNumber,
            holder: values.holder || "Name",
            expiry: values.expiry || "MM/YY",
          }}
        />
      </div>

      <div className="ui-field">
        <span className="ui-label">Kartenfarbe: {selectedColorName}</span>
        <div className="ui-swatches" role="group" aria-label="Kartenfarbe auswählen">
          {cardColors.map((option) => (
            <button
              key={option.value}
              type="button"
              className="ui-swatch"
              aria-label={`${option.name} auswählen`}
              aria-pressed={color === option.value}
              style={{ background: option.value }}
              onClick={() => onColor(option.value)}
            />
          ))}
        </div>
      </div>

      <div className="ui-field-grid">
        <Field label="Kassenname" error={errors.accountName} span={2}>
          <input
            className="ui-input"
            name="accountName"
            autoComplete="off"
            required
            aria-invalid={Boolean(errors.accountName)}
            maxLength={nameLimit}
            value={values.accountName}
            onChange={(event) => onValue("accountName", filterLetters(event.target.value, nameLimit))}
            placeholder="Zum Beispiel Getränkekasse"
          />
        </Field>
        <Field label="Kartennummer" error={errors.cardNumber} span={2} hint="Dient nur der Darstellung der Karte.">
          <input
            className="ui-input"
            name="cardNumber"
            autoComplete="off"
            inputMode="numeric"
            required
            aria-invalid={Boolean(errors.cardNumber)}
            maxLength={19}
            value={values.cardNumber}
            onChange={(event) => onValue("cardNumber", formatCardNumber(event.target.value))}
            placeholder="1234 5678 9012 3456"
          />
        </Field>
        <Field label="Karteninhaber" error={errors.holder}>
          <input
            className="ui-input"
            name="holder"
            autoComplete="name"
            required
            aria-invalid={Boolean(errors.holder)}
            maxLength={nameLimit}
            value={values.holder}
            onChange={(event) => onValue("holder", filterLetters(event.target.value, nameLimit))}
            placeholder="Vor- und Nachname"
          />
        </Field>
        <Field label="Ablaufdatum" error={errors.expiry}>
          <input
            className="ui-input"
            name="expiry"
            autoComplete="cc-exp"
            inputMode="numeric"
            required
            aria-invalid={Boolean(errors.expiry)}
            maxLength={5}
            value={values.expiry}
            onChange={(event) => onExpiry(event.target.value)}
            placeholder="MM/YY"
          />
        </Field>
      </div>
    </>
  );
}

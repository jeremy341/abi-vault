import type { FinanceControlSettings } from "@/features/finance/actions/controls";

/* The rules of one class as the form holds them. Pure helpers only: no React, no server calls. */

export type ControlsForm = {
  fourEyes: boolean;
  receiptEnabled: boolean;
  receiptEuro: string;
  cashCountEnabled: boolean;
  cashCountEuro: string;
  reminderDays: string;
};

/** The values a class gets before anyone changes anything (the database uses the same ones). */
export const RECOMMENDED_CONTROLS: ControlsForm = {
  fourEyes: true,
  receiptEnabled: true,
  receiptEuro: "25,00",
  cashCountEnabled: true,
  cashCountEuro: "50,00",
  reminderDays: "7",
};

/** The payload that `saveFinanceControls` takes. Its schema is strict, so the keys must not change. */
export type ControlsPayload = {
  fourEyes: boolean;
  receiptRequiredAboveEuro: string | null;
  cashCountConfirmAboveEuro: string | null;
  receiptReminderDays: number;
};

const HUNDRED = BigInt(100);
const EURO_INPUT = /^(0|[1-9]\d{0,16})(?:[,.]\d{1,2})?$/;

export function euroInputFromMinor(value: string | null) {
  if (value === null) return "";
  const minor = BigInt(value);
  return `${minor / HUNDRED},${(minor % HUNDRED).toString().padStart(2, "0")}`;
}

/** Cents from what a person typed: "25", "25,5" and "25.50" work, "1.000,00" does not. */
export function parseEuroInput(value: string): bigint | null {
  const text = value.trim();
  if (!EURO_INPUT.test(text)) return null;
  const [euros, fraction = ""] = text.replace(",", ".").split(".");
  return BigInt(euros) * HUNDRED + BigInt(fraction.padEnd(2, "0"));
}

export function formatEuro(minor: bigint) {
  return new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" }).format(Number(minor) / 100);
}

export function formFromSettings(data: FinanceControlSettings): ControlsForm {
  return {
    fourEyes: data.fourEyes,
    receiptEnabled: data.receiptRequiredAboveMinor !== null,
    // A switched-off amount keeps a sensible value, so switching it on again never starts empty.
    receiptEuro: data.receiptRequiredAboveMinor === null ? RECOMMENDED_CONTROLS.receiptEuro : euroInputFromMinor(data.receiptRequiredAboveMinor),
    cashCountEnabled: data.cashCountConfirmAboveMinor !== null,
    cashCountEuro: data.cashCountConfirmAboveMinor === null ? RECOMMENDED_CONTROLS.cashCountEuro : euroInputFromMinor(data.cashCountConfirmAboveMinor),
    reminderDays: String(data.receiptReminderDays),
  };
}

export function toPayload(form: ControlsForm): ControlsPayload {
  return {
    fourEyes: form.fourEyes,
    receiptRequiredAboveEuro: form.receiptEnabled ? form.receiptEuro : null,
    cashCountConfirmAboveEuro: form.cashCountEnabled ? form.cashCountEuro : null,
    receiptReminderDays: Number(form.reminderDays),
  };
}

export type ControlsErrors = Partial<Record<"receiptEuro" | "cashCountEuro" | "reminderDays", string>>;

const EURO_ERROR = "Bitte gib einen Betrag in Euro ein, zum Beispiel 25 oder 25,50. Ohne Tausenderpunkt.";

export function validateControls(form: ControlsForm): ControlsErrors {
  const errors: ControlsErrors = {};
  if (form.receiptEnabled && parseEuroInput(form.receiptEuro) === null) errors.receiptEuro = EURO_ERROR;
  if (form.cashCountEnabled && parseEuroInput(form.cashCountEuro) === null) errors.cashCountEuro = EURO_ERROR;
  const days = Number(form.reminderDays);
  if (!/^\d{1,2}$/.test(form.reminderDays.trim()) || days < 1 || days > 90) errors.reminderDays = "Bitte gib eine Zahl von 1 bis 90 ein.";
  return errors;
}

/** True when the saved rules and the form say the same thing, however the amounts are written. */
export function sameControls(a: ControlsForm, b: ControlsForm) {
  const amount = (enabled: boolean, euro: string) => (enabled ? parseEuroInput(euro)?.toString() ?? `?${euro.trim()}` : null);
  return a.fourEyes === b.fourEyes
    && amount(a.receiptEnabled, a.receiptEuro) === amount(b.receiptEnabled, b.receiptEuro)
    && amount(a.cashCountEnabled, a.cashCountEuro) === amount(b.cashCountEnabled, b.cashCountEuro)
    && Number(a.reminderDays) === Number(b.reminderDays);
}

export function matchesRecommended(form: ControlsForm) {
  return sameControls(form, RECOMMENDED_CONTROLS);
}

/* Examples that always use the amount the person typed. */

export function receiptExample(minor: bigint) {
  if (minor === BigInt(0)) return "Beispiel: Bei 0,00 € braucht jede Ausgabe einen Beleg.";
  return `Beispiel: Bei ${formatEuro(minor)} braucht eine Ausgabe von ${formatEuro(minor + BigInt(1))} einen Beleg. Eine Ausgabe von genau ${formatEuro(minor)} braucht keinen.`;
}

export function cashCountExample(minor: bigint) {
  return `Beispiel: Zählt ihr mehr als ${formatEuro(minor)} in einer Kasse, bestätigt eine zweite Person den Kassensturz. Bei einem Fehlbetrag oder Überschuss ist das immer nötig, auch bei weniger Geld.`;
}

export function reminderExample(days: number) {
  return `Beispiel: Fehlt der Beleg ${days === 1 ? "einen Tag" : `${days} Tage`} nach der Buchung, steht dort „Beleg fehlt seit ${days} ${days === 1 ? "Tag" : "Tagen"}“, in Rot.`;
}

/* What the rules say today, as short values for the read-only view and the "Empfohlen" marker. */

export type ControlValues = { receipt: string; reminder: string; cashCount: string; fourEyes: string };

function amountValue(enabled: boolean, euro: string, off: string) {
  if (!enabled) return off;
  const minor = parseEuroInput(euro);
  if (minor === null) return off;
  return minor === BigInt(0) ? "jede Ausgabe" : `über ${formatEuro(minor)}`;
}

export function describeValues(form: ControlsForm): ControlValues {
  const days = Number(form.reminderDays);
  return {
    receipt: amountValue(form.receiptEnabled, form.receiptEuro, "Kein Beleg nötig"),
    reminder: Number.isInteger(days) && days >= 1 && days <= 90 ? `Nach ${days} ${days === 1 ? "Tag" : "Tagen"}` : "–",
    cashCount: form.cashCountEnabled && parseEuroInput(form.cashCountEuro) !== null ? `Ab mehr als ${formatEuro(parseEuroInput(form.cashCountEuro) as bigint)}` : "Nie nötig",
    fourEyes: form.fourEyes ? "Ja" : "Nein",
  };
}

/** What each rule recommends, short enough for a small marker. */
export function recommendedValues(): ControlValues {
  return describeValues(RECOMMENDED_CONTROLS);
}

/* The "this will change" list shown before saving. */

export type ControlChange = {
  key: "fourEyes" | "receipt" | "cashCount" | "reminder";
  title: string;
  /** What is true after saving, in one sentence. */
  text: string;
  /** Anything that makes the rules weaker needs a closer look. */
  loosens: boolean;
  /** What else happens because of it. Only set when it matters. */
  consequence?: string;
};

/** One change as the save bar shows it: what changes, then what follows from it. */
export function changeSentence(change: ControlChange) {
  return change.consequence ? `${change.text} ${change.consequence}` : change.text;
}

function amountText(enabled: boolean, euro: string) {
  if (!enabled) return "aus";
  const minor = parseEuroInput(euro);
  return minor === null ? euro : formatEuro(minor);
}

export function describeChanges(before: ControlsForm, after: ControlsForm): ControlChange[] {
  const changes: ControlChange[] = [];

  if (before.fourEyes !== after.fourEyes) {
    changes.push(after.fourEyes
      ? {
          key: "fourEyes",
          title: "Zweite Person für Belege",
          text: "Einen Beleg gibt künftig eine zweite Person frei.",
          loosens: false,
        }
      : {
          key: "fourEyes",
          title: "Zweite Person für Belege",
          text: "Jede Person darf ihre eigenen Belege selbst freigeben.",
          loosens: true,
          consequence: "Dann schaut niemand mehr gegen, und Fehler fallen später auf.",
        });
  }

  const beforeReceipt = before.receiptEnabled ? parseEuroInput(before.receiptEuro) : null;
  const afterReceipt = after.receiptEnabled ? parseEuroInput(after.receiptEuro) : null;
  if (amountText(before.receiptEnabled, before.receiptEuro) !== amountText(after.receiptEnabled, after.receiptEuro)) {
    const loosens = before.receiptEnabled && (!after.receiptEnabled || (beforeReceipt !== null && afterReceipt !== null && afterReceipt > beforeReceipt));
    changes.push({
      key: "receipt",
      title: "Beleg für Ausgaben",
      text: !after.receiptEnabled
        ? "Keine Ausgabe braucht mehr einen Beleg."
        : `Beleg bei Ausgaben über ${amountText(true, after.receiptEuro)} (vorher: ${amountText(before.receiptEnabled, before.receiptEuro) === "aus" ? "nie nötig" : `über ${amountText(true, before.receiptEuro)}`}).`,
      loosens,
      consequence: loosens
        ? "Das gilt sofort auch für schon gebuchte Ausgaben."
        : "Das gilt sofort auch für schon gebuchte Ausgaben, dort kann „Beleg fehlt“ erscheinen.",
    });
  }

  const beforeCash = before.cashCountEnabled ? parseEuroInput(before.cashCountEuro) : null;
  const afterCash = after.cashCountEnabled ? parseEuroInput(after.cashCountEuro) : null;
  if (amountText(before.cashCountEnabled, before.cashCountEuro) !== amountText(after.cashCountEnabled, after.cashCountEuro)) {
    const loosens = before.cashCountEnabled && (!after.cashCountEnabled || (beforeCash !== null && afterCash !== null && afterCash > beforeCash));
    changes.push({
      key: "cashCount",
      title: "Kassensturz bestätigen",
      text: !after.cashCountEnabled
        ? "Kein Kassensturz braucht mehr eine zweite Person."
        : `Zweite Person ab mehr als ${amountText(true, after.cashCountEuro)} oder bei Abweichung.`,
      loosens,
      consequence: loosens
        ? "Dann prüft niemand eine Abweichung in der Kasse gegen."
        : undefined,
    });
  }

  if (Number(before.reminderDays) !== Number(after.reminderDays)) {
    const days = Number(after.reminderDays);
    changes.push({
      key: "reminder",
      title: "Hinweis bei fehlendem Beleg",
      text: `„Beleg fehlt“ wird nach ${days} ${days === 1 ? "Tag" : "Tagen"} rot (vorher: ${Number(before.reminderDays)}).`,
      loosens: false,
    });
  }

  return changes;
}

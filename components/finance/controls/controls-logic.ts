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

/* What the rules mean today, in sentences. */

export function describeRules(form: ControlsForm): string[] {
  const lines: string[] = [];
  const receipt = form.receiptEnabled ? parseEuroInput(form.receiptEuro) : null;
  if (!form.receiptEnabled) lines.push("Kein Beleg ist Pflicht. Auch große Ausgaben brauchen keinen.");
  else if (receipt !== null) lines.push(receipt === BigInt(0)
    ? "Jede Ausgabe braucht einen geprüften Beleg."
    : `Eine Ausgabe über ${formatEuro(receipt)} braucht einen geprüften Beleg.`);
  lines.push(form.fourEyes
    ? "Einen Beleg gibt eine zweite Person frei, nicht die Person, die ihn hochgeladen oder gebucht hat."
    : "Jede Person im Finanzteam darf auch ihre eigenen Belege freigeben.");
  const cash = form.cashCountEnabled ? parseEuroInput(form.cashCountEuro) : null;
  if (!form.cashCountEnabled) lines.push("Kein Kassensturz muss bestätigt werden.");
  else if (cash !== null) lines.push(`Ein Kassensturz mit mehr als ${formatEuro(cash)} oder mit Abweichung bestätigt eine zweite Person.`);
  const days = Number(form.reminderDays);
  if (Number.isInteger(days) && days >= 1 && days <= 90) lines.push(`Nach ${days} ${days === 1 ? "Tag" : "Tagen"} ohne Beleg wird der Hinweis rot.`);
  return lines;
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
          text: "Eingeschaltet: Wer einen Beleg hochlädt oder bucht, gibt ihn nicht selbst frei.",
          loosens: false,
        }
      : {
          key: "fourEyes",
          title: "Zweite Person für Belege",
          text: "Ausgeschaltet: Jede Person im Finanzteam darf ihre eigenen Belege selbst freigeben.",
          loosens: true,
          consequence: "Dann schaut niemand mehr über die Schulter, wenn ein Beleg als geprüft gilt. Fehler und Tricks fallen später auf.",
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
        ? "Ausgeschaltet: Keine Ausgabe braucht einen Beleg."
        : `Eine Ausgabe über ${amountText(true, after.receiptEuro)} braucht einen geprüften Beleg (vorher: ${amountText(before.receiptEnabled, before.receiptEuro) === "aus" ? "kein Beleg nötig" : `über ${amountText(true, before.receiptEuro)}`}).`,
      loosens,
      consequence: loosens
        ? "Das gilt sofort auch für Ausgaben, die schon gebucht sind. In Monaten, die noch nicht abgeschlossen sind, fehlt dann bei manchen Buchungen kein Beleg mehr. Abgeschlossene Monate bleiben, wie sie sind."
        : "Das gilt sofort auch für Ausgaben, die schon gebucht sind. Bei Buchungen, die jetzt einen Beleg brauchen, steht „Beleg fehlt“, und der Monat lässt sich erst abschließen, wenn der Beleg da ist. Abgeschlossene Monate bleiben, wie sie sind.",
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
        ? "Ausgeschaltet: Kein Kassensturz muss von einer zweiten Person bestätigt werden."
        : `Ein Kassensturz mit mehr als ${amountText(true, after.cashCountEuro)} oder mit Abweichung bestätigt eine zweite Person.`,
      loosens,
      consequence: loosens
        ? "Dann fällt eine Abweichung in der Kasse später auf, weil sie niemand gegenprüfen muss."
        : undefined,
    });
  }

  if (Number(before.reminderDays) !== Number(after.reminderDays)) {
    const days = Number(after.reminderDays);
    changes.push({
      key: "reminder",
      title: "Hinweis bei fehlendem Beleg",
      text: `Nach ${days} ${days === 1 ? "Tag" : "Tagen"} ohne Beleg wird der Hinweis rot (vorher: ${Number(before.reminderDays)}).`,
      loosens: false,
    });
  }

  return changes;
}

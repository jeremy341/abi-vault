const currency = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });
const calendar = new Intl.DateTimeFormat("de-DE", { dateStyle: "long", timeZone: "Europe/Berlin" });

export const euro = (cents: number) => currency.format(cents / 100);
export const dateLabel = (iso: string) => calendar.format(new Date(iso));

export const statusLabel = { pending: "Offen", needs_correction: "Korrektur nötig", completed: "Erstattet", withdrawn: "Zurückgezogen" } as const;

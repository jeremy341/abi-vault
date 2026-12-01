/** The book date follows the committee's calendar, not UTC or the device's zone. */
const calendar = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit",
});

export function berlinBookingDate(now = new Date()) {
  return calendar.format(now);
}

/** Only an amount and a generic label can cross from another finance workflow. */
export function readBookingDraft(raw: string | null) {
  try {
    const data = JSON.parse(raw ?? "null");
    if (!data || !["Beitrag", "Erstattung"].includes(data.title)
      || (data.direction !== "income" && data.direction !== "expense")
      || typeof data.amountMinor !== "string" || !/^[1-9]\d{0,14}$/.test(data.amountMinor)) return null;
    const cents = BigInt(data.amountMinor);
    return {
      title: data.title as "Beitrag" | "Erstattung",
      type: data.direction === "income" ? "Einnahme" as const : "Ausgabe" as const,
      amount: `${cents / BigInt(100)},${String(cents % BigInt(100)).padStart(2, "0")}`,
    };
  } catch {
    return null;
  }
}

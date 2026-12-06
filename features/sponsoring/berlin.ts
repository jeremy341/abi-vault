/**
 * "Today" as the class experiences it. Servers and browsers can sit in other time zones, so a
 * day that is built from `new Date()` alone can be off by one around midnight.
 */
const berlin = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit" });

/** The calendar day in Berlin as "yyyy-mm-dd". `now` is injectable for tests. */
export function berlinDay(now: Date = new Date()) {
  const parts = Object.fromEntries(berlin.formatToParts(now).map((part) => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

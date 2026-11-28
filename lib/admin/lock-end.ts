const zone = "Europe/Berlin";
const yearOf = (date: Date) => new Intl.DateTimeFormat("de-DE", { year: "numeric", timeZone: zone }).format(date);
const count = (value: number, one: string, many: string) => `in ${value} ${value === 1 ? one : many}`;

/** Rounds up, so the wait is never shown as shorter than it is. */
export function timeLeft(milliseconds: number) {
  const minutes = Math.max(1, Math.ceil(milliseconds / 60_000));
  if (minutes < 60) return count(minutes, "Minute", "Minuten");
  const hours = Math.ceil(milliseconds / 3_600_000);
  if (hours < 48) return count(hours, "Stunde", "Stunden");
  return count(Math.ceil(milliseconds / 86_400_000), "Tag", "Tagen");
}

/** The end of a timed lock in German school time: the day to show large, and the line under it. */
export function describeLockEnd(until: string, now = new Date()) {
  const end = new Date(until);
  const day = new Intl.DateTimeFormat("de-DE", {
    day: "numeric",
    month: "long",
    year: yearOf(end) === yearOf(now) ? undefined : "numeric",
    timeZone: zone,
  }).format(end);
  const weekday = new Intl.DateTimeFormat("de-DE", { weekday: "long", timeZone: zone }).format(end);
  const time = new Intl.DateTimeFormat("de-DE", { hour: "2-digit", minute: "2-digit", timeZone: zone }).format(end);
  return { day, detail: `${weekday} um ${time} Uhr`, left: timeLeft(end.getTime() - now.getTime()) };
}

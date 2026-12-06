export type AuditFilterValues = {
  from: string;
  to: string;
  kind: string;
  person: string;
  /** A second, screen-specific choice such as the receipt status. */
  extra?: string;
  /** Free text, matched against everything the row says. */
  query?: string;
  /** A named check from the overview. */
  finding?: string;
};

type FilterableAuditRow = {
  date: string;
  kind: string;
  person: string;
  extra?: string;
  cells?: ReadonlyArray<string>;
  findings?: ReadonlyArray<string>;
};

/** The calendar day a value falls on in Berlin, as yyyy-mm-dd. */
export function dateKey(value: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = new Date(value);
  if (Number.isNaN(date.valueOf())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Berlin",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const part = (type: "year" | "month" | "day") => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function filterAuditRows<T extends FilterableAuditRow>(rows: ReadonlyArray<T>, filters: AuditFilterValues) {
  const words = (filters.query ?? "").toLocaleLowerCase("de-DE").split(/\s+/).filter(Boolean);
  return rows.filter((row) => {
    const date = dateKey(row.date);
    if (filters.from && date < filters.from) return false;
    if (filters.to && date > filters.to) return false;
    if (filters.kind && row.kind !== filters.kind) return false;
    if (filters.person && row.person !== filters.person) return false;
    if (filters.extra && row.extra !== filters.extra) return false;
    if (filters.finding && !row.findings?.includes(filters.finding)) return false;
    if (!words.length) return true;
    const text = (row.cells ?? []).join(" ").toLocaleLowerCase("de-DE");
    return words.every((word) => text.includes(word));
  });
}

/** Rows already sorted by time, gathered under the day they happened on. */
export function groupByDay<T extends { date: string }>(rows: ReadonlyArray<T>) {
  const groups: { day: string; rows: T[] }[] = [];
  for (const row of rows) {
    const day = dateKey(row.date);
    const last = groups[groups.length - 1];
    if (last && last.day === day) last.rows.push(row);
    else groups.push({ day, rows: [row] });
  }
  return groups;
}

export function dayLabel(day: string) {
  const date = new Date(`${day}T00:00:00.000Z`);
  if (Number.isNaN(date.valueOf())) return "Ohne Datum";
  return new Intl.DateTimeFormat("de-DE", { timeZone: "UTC", weekday: "short", day: "numeric", month: "long", year: "numeric" }).format(date);
}

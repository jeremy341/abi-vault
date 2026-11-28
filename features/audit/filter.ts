export type AuditFilterValues = {
  from: string;
  to: string;
  kind: string;
  person: string;
};

type FilterableAuditRow = { date: string; kind: string; person: string };

function dateKey(value: string) {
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
  return rows.filter((row) => {
    const date = dateKey(row.date);
    return (!filters.from || date >= filters.from)
      && (!filters.to || date <= filters.to)
      && (!filters.kind || row.kind === filters.kind)
      && (!filters.person || row.person === filters.person);
  });
}

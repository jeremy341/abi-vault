export type DayGroup<T> = {
  key: string;
  label: string;
  items: T[];
};

const sameYearFormat = new Intl.DateTimeFormat("de-DE", {
  weekday: "short",
  day: "numeric",
  month: "long",
});

const otherYearFormat = new Intl.DateTimeFormat("de-DE", {
  day: "numeric",
  month: "long",
  year: "numeric",
});

function dayKey(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function dayNumber(date: Date) {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000;
}

function dayLabel(date: Date, now: Date) {
  const difference = dayNumber(now) - dayNumber(date);
  if (difference === 0) return "Heute";
  if (difference === 1) return "Gestern";
  if (date.getFullYear() === now.getFullYear()) return sameYearFormat.format(date);
  return otherYearFormat.format(date);
}

/** Groups already-sorted items by calendar day, keeping first-seen order. */
export function groupByDay<T>(
  items: readonly T[],
  getDate: (item: T) => Date | string | number,
  now: Date = new Date(),
): DayGroup<T>[] {
  const groups: DayGroup<T>[] = [];
  const byKey = new Map<string, DayGroup<T>>();

  for (const item of items) {
    const date = new Date(getDate(item));
    const key = dayKey(date);
    let group = byKey.get(key);
    if (!group) {
      group = { key, label: dayLabel(date, now), items: [] };
      byKey.set(key, group);
      groups.push(group);
    }
    group.items.push(item);
  }

  return groups;
}

export function sumMinor<T>(items: readonly T[], getMinor: (item: T) => bigint) {
  return items.reduce((total, item) => total + getMinor(item), BigInt(0));
}

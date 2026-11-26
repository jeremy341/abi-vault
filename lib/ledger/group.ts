export type MonthGroup<T> = {
  key: string;
  label: string;
  items: T[];
};

const monthFormat = new Intl.DateTimeFormat("de-DE", { month: "long", year: "numeric" });

/** Groups already-sorted items by calendar month, keeping first-seen order. */
export function groupByMonth<T>(
  items: readonly T[],
  getDate: (item: T) => Date | string | number,
): MonthGroup<T>[] {
  const groups: MonthGroup<T>[] = [];
  const byKey = new Map<string, MonthGroup<T>>();

  for (const item of items) {
    const date = new Date(getDate(item));
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    let group = byKey.get(key);
    if (!group) {
      group = { key, label: monthFormat.format(date), items: [] };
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

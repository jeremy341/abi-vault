/* The audit RPCs return at most 200 rows. These helpers walk them to the end, so the filters and the
   CSV export on the audit screens cover the whole record and not only the newest page. */

export const AUDIT_PAGE = 200;
export const AUDIT_ROW_CAP = 5000;

type PageResult<T> = { ok: true; items: T[] } | { ok: false };

export type Collected<T> =
  | { ok: true; items: T[]; /** More rows exist than the cap. */ capped: boolean; /** Some rows could not be reached. */ incomplete: boolean }
  | { ok: false };

function collector<T extends { id: string }>(cap: number) {
  const seen = new Set<string>();
  const items: T[] = [];
  return {
    items,
    add(rows: ReadonlyArray<T>) {
      let added = 0;
      for (const row of rows) {
        if (seen.has(row.id)) continue;
        seen.add(row.id);
        items.push(row);
        added += 1;
      }
      return added;
    },
    full: () => items.length > cap,
    done(more: boolean, incomplete = false): Collected<T> {
      return { ok: true, items: items.slice(0, cap), capped: more || items.length > cap, incomplete };
    },
  };
}

/** For lists with a stable order, such as receipts. */
export async function collectByOffset<T extends { id: string }>(
  fetchPage: (offset: number) => Promise<PageResult<T>>,
  cap = AUDIT_ROW_CAP,
): Promise<Collected<T>> {
  const found = collector<T>(cap);
  for (let offset = 0; ; offset += AUDIT_PAGE) {
    const page = await fetchPage(offset);
    if (!page.ok) return { ok: false };
    const added = found.add(page.items);
    if (page.items.length < AUDIT_PAGE || !added) return found.done(false);
    if (found.full()) return found.done(true);
  }
}

function dayBefore(day: string) {
  const date = new Date(`${day}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

export type DayWindow = { from: string | null; to: string | null; offset: number };

/**
 * For bookings, newest day first. Bookings of one day can share every sort key, so paging by offset
 * across days could drop or repeat rows. Each step therefore asks again from the last day it saw.
 */
export async function collectByDay<T extends { id: string; date: string }>(
  fetchPage: (window: DayWindow) => Promise<PageResult<T>>,
  cap = AUDIT_ROW_CAP,
): Promise<Collected<T>> {
  const found = collector<T>(cap);
  let to: string | null = null;
  for (;;) {
    const page: PageResult<T> = await fetchPage({ from: null, to, offset: 0 });
    if (!page.ok) return { ok: false };
    if (page.items.length < AUDIT_PAGE) {
      found.add(page.items);
      return found.done(false);
    }
    const oldest: string = page.items[page.items.length - 1]!.date;
    if (page.items[0]!.date !== oldest) {
      found.add(page.items.filter((row) => row.date > oldest));
      to = oldest;
    } else {
      /* A single day fills the page: read that day by offset, then continue with the day before. */
      found.add(page.items);
      for (let offset = AUDIT_PAGE; !found.full(); offset += AUDIT_PAGE) {
        const rest = await fetchPage({ from: oldest, to: oldest, offset });
        if (!rest.ok) return { ok: false };
        const added = found.add(rest.items);
        if (rest.items.length < AUDIT_PAGE || !added) break;
      }
      to = dayBefore(oldest);
    }
    if (found.full()) return found.done(true);
  }
}

/** The smallest later timestamp the database can tell apart: one microsecond on. */
export function justAfter(timestamp: string) {
  const match = /^(\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2})(?:\.(\d+))?(Z|[+-]\d{2}(?::?\d{2})?)$/.exec(timestamp);
  if (!match) return timestamp;
  const [, seconds, fraction = "", zone] = match;
  const micro = Number(fraction.padEnd(6, "0").slice(0, 6)) + 1;
  if (micro < 1_000_000) return `${seconds}.${String(micro).padStart(6, "0")}${zone}`;
  return new Date(Date.parse(`${seconds}${zone}`) + 1000).toISOString();
}

/** For the change log, which pages by "older than". Entries written at the same instant are kept together. */
export async function collectByTime<T extends { id: string; createdAt: string }>(
  fetchPage: (before: string | null) => Promise<PageResult<T>>,
  cap = AUDIT_ROW_CAP,
): Promise<Collected<T>> {
  const found = collector<T>(cap);
  let before: string | null = null;
  let incomplete = false;
  for (;;) {
    const page: PageResult<T> = await fetchPage(before);
    if (!page.ok) return { ok: false };
    const added = found.add(page.items);
    if (page.items.length < AUDIT_PAGE) return found.done(false, incomplete);
    if (found.full()) return found.done(true, incomplete);
    const oldest = page.items[page.items.length - 1]!.createdAt;
    if (added) {
      before = justAfter(oldest);
    } else {
      /* More entries share one instant than a page holds. The rest of that instant cannot be asked for. */
      incomplete = true;
      before = oldest;
    }
  }
}

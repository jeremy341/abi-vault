/* Helpers for the booking form: "Wie letztes Mal" suggestions and the warning about a double entry. */

import { duplicateDraft, type BookingDraft, type LedgerEntry } from "./ledger";

export type RecentBooking = {
  id: string;
  title: string;
  date: string;
  type: LedgerEntry["type"];
  amountMinor: string;
  category: string;
  walletId: string | null;
  account: string;
};

export type QuickBooking = {
  /** The most recent booking with this title. */
  sourceId: string;
  title: string;
  /** Absolute amount in cents, for showing. */
  amountMinor: string;
  type: "income" | "expense";
  /** How often a booking with this title was found. */
  count: number;
  lastDate: string;
  draft: BookingDraft;
};

/** Upper and lower case, extra spaces and a trailing dot do not make a different title. */
export function normalizeTitle(title: string) {
  return title.trim().replace(/\s+/g, " ").replace(/\.$/, "").toLocaleLowerCase("de-DE");
}

const absolute = (value: bigint) => (value < BigInt(0) ? -value : value);

/**
 * Bookings the committee repeats, ready to copy: one per title, the most often used first.
 * The amount, category and register are those of the latest booking with that title.
 */
export function quickBookings(items: readonly RecentBooking[], wallets: ReadonlyArray<{ id: string }>, limit = 5): QuickBooking[] {
  const groups = new Map<string, { latest: RecentBooking; count: number }>();
  for (const item of items) {
    if (item.type === "transfer" || !normalizeTitle(item.title)) continue;
    const key = `${item.type}|${normalizeTitle(item.title)}`;
    const group = groups.get(key);
    if (!group) groups.set(key, { latest: item, count: 1 });
    else {
      group.count += 1;
      if (item.date > group.latest.date) group.latest = item;
    }
  }
  const result: QuickBooking[] = [];
  for (const { latest, count } of groups.values()) {
    const draft = duplicateDraft(latest, wallets);
    if (!draft) continue;
    result.push({
      sourceId: latest.id,
      title: latest.title,
      amountMinor: absolute(BigInt(latest.amountMinor)).toString(),
      type: latest.type === "income" ? "income" : "expense",
      count,
      lastDate: latest.date,
      draft,
    });
  }
  return result
    .sort((a, b) => b.count - a.count || b.lastDate.localeCompare(a.lastDate) || a.title.localeCompare(b.title, "de-DE"))
    .slice(0, limit);
}

/* A double entry ---------------------------------------------------------- */

function dayNumber(iso: string) {
  const time = Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(time) ? null : Math.round(time / 86_400_000);
}

/** Booking dates of the last days that count as "the same booking again". */
export const DOUBLE_ENTRY_DAYS = 3;

/** First day of the window to ask the server for, as `YYYY-MM-DD`. */
export function doubleEntryStart(todayIso: string, days = DOUBLE_ENTRY_DAYS) {
  const day = dayNumber(todayIso);
  return day === null ? todayIso : new Date((day - days) * 86_400_000).toISOString().slice(0, 10);
}

/**
 * An earlier booking of the same kind, amount and title within a few days. The three must all match,
 * because a cake sale really can come back twice. `ignoreId` is the booking a copy was made from.
 */
export function findDoubleEntry(
  candidate: { type: "income" | "expense"; amountMinor: bigint; title: string },
  existing: readonly RecentBooking[],
  todayIso: string,
  ignoreId?: string,
  days = DOUBLE_ENTRY_DAYS,
): RecentBooking | null {
  const today = dayNumber(todayIso);
  if (today === null) return null;
  const title = normalizeTitle(candidate.title);
  let found: RecentBooking | null = null;
  for (const item of existing) {
    if (item.id === ignoreId || item.type !== candidate.type) continue;
    if (absolute(BigInt(item.amountMinor)) !== candidate.amountMinor) continue;
    if (normalizeTitle(item.title) !== title) continue;
    const day = dayNumber(item.date);
    if (day === null || Math.abs(today - day) > days) continue;
    if (!found || item.date > found.date) found = item;
  }
  return found;
}

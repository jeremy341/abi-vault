/*
 * A bank entry is often something a person already typed in by hand. Accepting it as well would
 * book the money twice, so entries that look alike are pointed out.
 */

type Entry = { amountMinor: number; date: string };
type Booking = Entry & { id: string; title: string; fromBank: boolean };

/* A transfer can take a few days to show up at the bank. */
const DAYS_APART = 3;
const DAY = 24 * 60 * 60 * 1000;

const time = (date: string) => Date.parse(`${date}T00:00:00Z`);

/** The closest hand-made booking with the same signed amount within a few days, if there is one. */
export function findLikelyDuplicate<T extends Booking>(entry: Entry, bookings: ReadonlyArray<T>): T | null {
  let best: T | null = null;
  let bestGap = Number.POSITIVE_INFINITY;
  for (const booking of bookings) {
    if (booking.fromBank || booking.amountMinor !== entry.amountMinor) continue;
    const gap = Math.abs(time(booking.date) - time(entry.date)) / DAY;
    if (gap <= DAYS_APART && gap < bestGap) {
      best = booking;
      bestGap = gap;
    }
  }
  return best;
}

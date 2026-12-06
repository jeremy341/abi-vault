/* "Belege der Reihe nach": which bookings the walkthrough visits, and what it says at the end. */

export type WalkBooking = {
  id: string;
  title: string;
  date: string;
  amountMinor: string;
  category: string;
  account: string;
  canAttach?: boolean;
  receiptId: string | null;
  reviewStatus: "Geprüft" | "Zu prüfen" | "Ungültig";
};

/**
 * The bookings where a receipt can be attached right now, oldest first because they have waited longest.
 * A booking whose receipt already waits for review is left out: the person there only has to review it.
 */
export function walkthroughQueue<T extends WalkBooking>(items: readonly T[], mayUpload: boolean): T[] {
  if (!mayUpload) return [];
  return items
    .filter((item) => item.canAttach && !(item.receiptId && item.reviewStatus === "Zu prüfen"))
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
}

export type WalkResult = { uploaded: number; skipped: number; remaining: number };

const bookings = (count: number) => (count === 1 ? "1 Buchung" : `${count} Buchungen`);

/** The closing sentence. An upload is not the end: the receipt still waits for a check. */
export function walkthroughSummary({ uploaded, skipped, remaining }: WalkResult) {
  const parts: string[] = [];
  if (uploaded) parts.push(uploaded === 1 ? "1 Beleg hochgeladen. Er wartet jetzt auf die Prüfung." : `${uploaded} Belege hochgeladen. Sie warten jetzt auf die Prüfung.`);
  if (skipped) parts.push(skipped === 1 ? "1 Buchung hast du übersprungen." : `${skipped} Buchungen hast du übersprungen.`);
  if (remaining) parts.push(`${bookings(remaining)} ${remaining === 1 ? "hat" : "haben"} noch keinen Beleg und ${remaining === 1 ? "war" : "waren"} nicht in dieser Runde.`);
  return parts.length ? parts.join(" ") : "Du hast keinen Beleg hochgeladen.";
}

/** How far the walkthrough is, for the heading of a step. */
export function walkthroughProgress(index: number, total: number) {
  return `${Math.min(index + 1, total)} von ${total}`;
}

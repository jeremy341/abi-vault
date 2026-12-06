import type { AdminMember, AdminRestriction } from "@/features/admin/actions/admin";
import { dateKey } from "@/features/audit/filter";
import { ROLE_LABEL } from "@/features/people/roles";

/** The role in everyday words: Admin, Finanzteam, Mitglied. */
export const ROLE_NAMES = ROLE_LABEL;

export const shortDay = (value: string) => new Date(value).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });

export function restrictionLabel(restriction: Pick<AdminRestriction, "kind" | "until">) {
  if (restriction.kind === "banned") return "Dauerhaft gesperrt";
  return restriction.until ? `Gesperrt bis ${shortDay(restriction.until)}` : "Gesperrt";
}

export const activeRestriction = (member: Pick<AdminMember, "restrictions">) => member.restrictions.find((item) => item.active) ?? null;

const count = (value: number, one: string, many: string) => `${value.toLocaleString("de-DE")} ${value === 1 ? one : many}`;

/** What a person has recorded, in one line: the accountability view of the member list. */
export function activityLine(member: Pick<AdminMember, "bookings" | "receipts" | "lastActivity">) {
  if (!member.lastActivity && !member.bookings && !member.receipts) return "noch nichts erfasst";
  return [
    count(member.bookings, "Buchung", "Buchungen"),
    count(member.receipts, "Beleg", "Belege"),
    member.lastActivity ? `zuletzt ${shortDay(member.lastActivity)}` : "",
  ].filter(Boolean).join(" · ");
}

const berlinDay = (value: string) => new Date(`${dateKey(value)}T12:00:00Z`).getTime();

/** "heute", "gestern", "vor 3 Tagen", "vor 2 Wochen"; older than about two months: the date. Counted in Berlin days. */
export function relativeDay(value: string, now: Date) {
  const days = Math.round((berlinDay(now.toISOString()) - berlinDay(value)) / 86_400_000);
  if (Number.isNaN(days) || days < 0) return shortDay(value);
  if (days === 0) return "heute";
  if (days === 1) return "gestern";
  if (days < 7) return `vor ${days} Tagen`;
  if (days < 14) return "vor einer Woche";
  if (days < 60) return `vor ${Math.floor(days / 7)} Wochen`;
  return shortDay(value);
}

/**
 * For the member list: "Hat 1.056 Buchungen und 2 Belege eingetragen, zuletzt gestern."
 * This is the last time the person recorded something, not the last time they opened the app.
 */
export function activitySentence(member: Pick<AdminMember, "bookings" | "receipts" | "cashCounts" | "lastActivity">, now: Date) {
  const parts = [
    member.bookings ? count(member.bookings, "Buchung", "Buchungen") : "",
    member.receipts ? count(member.receipts, "Beleg", "Belege") : "",
    member.cashCounts ? count(member.cashCounts, "Kassensturz", "Kassenstürze") : "",
  ].filter(Boolean);
  if (!parts.length) return "Hat noch nichts eingetragen";
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} und ${parts[parts.length - 1]}` : parts[0];
  return `${list} eingetragen${member.lastActivity ? `, zuletzt ${relativeDay(member.lastActivity, now)}` : ""}`;
}

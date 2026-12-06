import type { AdminMember, AdminRestriction } from "@/features/admin/actions/admin";

export const ROLE_NAMES = { admin: "Administrator", supervisor: "Supervisor", student: "Student" } as const;

export const shortDay = (value: string) => new Date(value).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });

export function restrictionLabel(restriction: Pick<AdminRestriction, "kind" | "until">) {
  if (restriction.kind === "banned") return "Gebannt";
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

import { z } from "zod";

export const LOCK_DURATIONS = [
  { value: "day", label: "1 Tag", days: 1 },
  { value: "week", label: "1 Woche", days: 7 },
  { value: "month", label: "30 Tage", days: 30 },
  { value: "open", label: "Bis ich entsperre", days: null },
] as const;

export type LockDuration = (typeof LOCK_DURATIONS)[number]["value"];

const reason = z.string().trim().min(1).max(500);
const clerkUserId = z.string().trim().min(1).max(200);

export const restrictSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("locked"), clerkUserId, reason, duration: z.enum(["day", "week", "month", "open"]) }).strict(),
  z.object({ kind: z.literal("banned"), clerkUserId, reason }).strict(),
]);

export const liftSchema = z.object({ clerkUserId, reason }).strict();

/** When a lock of this length ends, or null for one that stays until lifted. */
export function untilFor(duration: LockDuration, now: Date) {
  const days = LOCK_DURATIONS.find((item) => item.value === duration)?.days ?? null;
  return days === null ? null : new Date(now.getTime() + days * 24 * 60 * 60 * 1000).toISOString();
}

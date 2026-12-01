import { z } from "zod";
import { parseEuroToMinor } from "@/lib/finance/money";

const cents = z.string().regex(/^\d+$/);
const name = z.string().trim().min(1);
export const optionSchema = z.object({ id: z.string().uuid(), title: z.string(), date: z.string().nullable(), amount: cents });
export const snapshotSchema = z.object({
  title: z.string(),
  lines: z.array(z.object({
    id: z.string().uuid(), label: z.string(), planned: cents, committed: cents, actual: cents,
    bookings: z.array(optionSchema.extend({ counts: z.boolean() })),
  })),
});
export type Budget = z.infer<typeof snapshotSchema>;
export type BudgetLine = Budget["lines"][number];
export type Expense = z.infer<typeof optionSchema>;
const amount = z.string().trim().min(1).max(25).transform((value, ctx) => {
  // Always reject malformed grouping rather than silently treating "2.5,00" as 25 EUR.
  if (/^(?:(?:0|[1-9]\d*)(?:[.,]\d{1,2})?|[1-9]\d{0,2}(?:\.\d{3})+,\d{1,2})$/.test(value)) {
    const minor = parseEuroToMinor(value);
    if (minor <= BigInt("99999999999")) return minor.toString();
  }
  ctx.addIssue({ code: "custom", message: "Ungültiger Betrag" });
  return z.NEVER;
});
const uuid = z.string().uuid();
const line = z.object({ label: name.max(80), planned: amount, committed: amount });
export const commandSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("event"), title: name.max(100), previous: z.string().nullable() }),
  line.extend({ type: z.literal("line"), previous: z.object({ id: uuid, label: z.string(), planned: cents, committed: cents }).nullable() }),
  z.object({ type: z.literal("link"), lineId: uuid, bookingId: uuid }),
  z.object({ type: z.literal("unlink"), lineId: uuid, bookingId: uuid }),
]);
export type BudgetCommand = z.input<typeof commandSchema>;

export function totals(lines: Pick<BudgetLine, "planned" | "committed" | "actual">[]) {
  return lines.reduce((s, l) => ({
    planned: s.planned + BigInt(l.planned), committed: s.committed + BigInt(l.committed), actual: s.actual + BigInt(l.actual),
  }), { planned: BigInt(0), committed: BigInt(0), actual: BigInt(0) });
}

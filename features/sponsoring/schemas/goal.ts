import { z } from "zod";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}, "Bitte gib ein gültiges Datum ein.");

export const sponsoringGoalSchema = z.object({
  goalAmountMinor: z.number().int().positive().max(Number.MAX_SAFE_INTEGER).nullable(),
  goalDeadline: isoDate.nullable().optional(),
}).strict().superRefine((value, context) => {
  if (value.goalAmountMinor === null && value.goalDeadline) {
    context.addIssue({ code: "custom", path: ["goalDeadline"], message: "Ohne Zielbetrag kann keine Frist gespeichert werden." });
  }
});

export type SponsoringGoalInput = z.input<typeof sponsoringGoalSchema>;

export type SponsoringGoal = {
  amountMinor: number;
  deadline: string | null;
};

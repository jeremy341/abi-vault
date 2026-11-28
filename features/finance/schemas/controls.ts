import { z } from "zod";

const MAX_MINOR = BigInt("9223372036854775807");

const euroThreshold = z.string()
  .trim()
  .regex(/^(0|[1-9]\d{0,16})(?:[,.]\d{1,2})?$/)
  .transform((value, context) => {
    const [euros, fraction = ""] = value.replace(",", ".").split(".");
    const minor = BigInt(euros) * BigInt(100) + BigInt(fraction.padEnd(2, "0"));
    if (minor > MAX_MINOR) {
      context.addIssue({ code: "custom", message: "Der Betrag ist zu hoch." });
      return z.NEVER;
    }
    return minor.toString();
  });

export const financeControlsSchema = z.object({
  fourEyes: z.boolean(),
  receiptRequiredAboveEuro: euroThreshold.nullable(),
  cashCountConfirmAboveEuro: euroThreshold.nullable(),
  receiptReminderDays: z.number().int().min(1).max(90),
}).strict().transform((input) => ({
  fourEyes: input.fourEyes,
  receiptRequiredAboveMinor: input.receiptRequiredAboveEuro,
  cashCountConfirmAboveMinor: input.cashCountConfirmAboveEuro,
  receiptReminderDays: input.receiptReminderDays,
}));

export type FinanceControlsInput = z.input<typeof financeControlsSchema>;
export type ParsedFinanceControls = z.output<typeof financeControlsSchema>;

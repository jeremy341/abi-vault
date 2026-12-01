import { z } from "zod";

const periodId = z.string().uuid();
const closeReason = z.string().trim().min(1).max(500);

export const getPeriodCloseCheckSchema = z.object({
  periodId,
}).strict();

export const lockPeriodCheckedSchema = z.object({
  periodId,
  reason: closeReason,
  force: z.boolean(),
}).strict().superRefine((value, context) => {
  if (value.force && value.reason.length < 10) {
    context.addIssue({
      code: "custom",
      path: ["reason"],
      message: "Der Grund muss mindestens zehn Zeichen enthalten.",
    });
  }
});

export const unlockPeriodCheckedSchema = z.object({
  periodId,
  reason: z.string().trim().min(10).max(500),
}).strict();

const blockerCheckSchema = z.object({
  count: z.number().int().nonnegative(),
  examples: z.array(z.string().uuid()),
}).strict();

export const periodCloseCheckResultSchema = z.object({
  pendingReceipts: blockerCheckSchema,
  missingReceipts: blockerCheckSchema,
  pendingBankSuggestions: blockerCheckSchema,
  closesAt: z.iso.datetime({ offset: true }),
  monthEnded: z.boolean(),
  canLock: z.boolean(),
}).strict().superRefine((result, context) => {
  const hasOpenItems = result.pendingReceipts.count > 0
    || result.missingReceipts.count > 0
    || result.pendingBankSuggestions.count > 0;
  if (result.canLock !== (result.monthEnded && !hasOpenItems)) {
    context.addIssue({
      code: "custom",
      path: ["canLock"],
      message: "Der Abschlussstatus muss zum Monatsende und zu den offenen Punkten passen.",
    });
  }
});

export type GetPeriodCloseCheckInput = z.input<typeof getPeriodCloseCheckSchema>;
export type LockPeriodCheckedInput = z.input<typeof lockPeriodCheckedSchema>;
export type UnlockPeriodCheckedInput = z.input<typeof unlockPeriodCheckedSchema>;
export type PeriodCloseCheck = z.infer<typeof periodCloseCheckResultSchema>;

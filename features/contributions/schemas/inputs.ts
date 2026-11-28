import { z } from "zod";
import { parseIso } from "@/lib/ui/calendar";

const idSchema = z.string().uuid();
const amountSchema = z.number().int().safe().min(1).max(10_000_000_000);
const dateSchema = z.string().refine((value) => parseIso(value) !== null, "INVALID_DATE");
const reasonSchema = z.string().trim().min(1).max(500);

export const createContributionPlanSchema = z.object({
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(4000).optional(),
  amountMinor: amountSchema,
  dueOn: dateSchema,
  includeAll: z.boolean(),
}).strict();

export const addContributionDueSchema = z.object({
  planId: idSchema,
  clerkUserId: z.string().trim().min(1).max(255),
  amountMinor: z.number().int().safe().min(0).max(10_000_000_000).optional(),
  waivedReason: reasonSchema.optional(),
}).strict().superRefine((value, context) => {
  if (value.amountMinor !== undefined && !value.waivedReason) {
    context.addIssue({ code: "custom", path: ["waivedReason"], message: "DUE_REQUIRES_REASON" });
  }
});

export const recordContributionPaymentSchema = z.object({
  dueId: idSchema,
  amountMinor: amountSchema,
  paidOn: dateSchema,
  method: z.enum(["cash", "transfer", "other"]),
  note: z.string().trim().max(500).optional(),
  idempotencyKey: idSchema,
}).strict();

export const voidContributionPaymentSchema = z.object({
  paymentId: idSchema,
  reason: reasonSchema,
}).strict();

export const waiveContributionDueSchema = z.object({
  dueId: idSchema,
  reason: reasonSchema,
}).strict();

export const reduceContributionDueSchema = z.object({
  dueId: idSchema,
  amountMinor: z.number().int().safe().min(0).max(10_000_000_000),
  reason: reasonSchema,
}).strict();

export const archiveContributionPlanSchema = z.object({
  planId: idSchema,
}).strict();

export type CreateContributionPlanInput = z.input<typeof createContributionPlanSchema>;
export type AddContributionDueInput = z.input<typeof addContributionDueSchema>;
export type RecordContributionPaymentInput = z.input<typeof recordContributionPaymentSchema>;

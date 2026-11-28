import { z } from "zod";

const auditDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}, "Ungültiges Datum");

const dateFilterSchema = auditDateSchema.nullable().optional();

export const auditTransactionsInputSchema = z.object({
  from: dateFilterSchema,
  to: dateFilterSchema,
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).default(0),
}).strict().refine(({ from, to }) => !from || !to || from <= to, {
  message: "Der Zeitraum ist ungültig.",
  path: ["to"],
});

export const auditReceiptsInputSchema = z.object({
  status: z.enum(["pending", "approved", "rejected"]).nullable().optional().default(null),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).default(0),
}).strict();

export const auditLogInputSchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(50),
  before: z.string().datetime({ offset: true }).nullable().optional().default(null),
}).strict();

export const setAuditorInputSchema = z.object({
  clerkUserId: z.string().trim().min(1).max(255),
  enabled: z.boolean(),
}).strict();

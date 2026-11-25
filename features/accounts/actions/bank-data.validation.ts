import { z } from "zod";

export const bankConsentSchema = z.object({
  aspspName: z.string().trim().min(1).max(120),
  country: z.string().regex(/^[A-Za-z]{2}$/).transform((country) => country.toUpperCase()),
}).strict();

export const bankConnectionIdSchema = z.object({
  connectionId: z.string().uuid(),
}).strict();

export const bankAccountIdSchema = z.string().uuid();

export const bankTransactionReviewSchema = z.object({
  transactionId: z.string().uuid(),
  decision: z.enum(["approve", "dismiss"]),
}).strict();

export const bankSyncRequestSchema = bankConnectionIdSchema;

export const bankCountrySchema = z.string().regex(/^[A-Za-z]{2}$/).transform((country) => country.toUpperCase());

export const bankCallbackSchema = z.object({
  code: z.string().min(1).max(4096),
  state: z.string().min(87).max(87).regex(/^[A-Za-z0-9_-]{43}\.[A-Za-z0-9_-]{43}$/),
}).strict();

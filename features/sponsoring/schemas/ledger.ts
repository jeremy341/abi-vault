import { z } from "zod";
import { parseEuroToMinor } from "@/lib/finance/money";
import { parseIso } from "@/lib/ui/calendar";

const MAX_POSTGRES_BIGINT = BigInt("9223372036854775807");

export function parseSponsorPaymentAmount(value: string): bigint | null {
  try {
    const amountMinor = parseEuroToMinor(value);
    return amountMinor > BigInt(0) && amountMinor <= MAX_POSTGRES_BIGINT ? amountMinor : null;
  } catch {
    return null;
  }
}

export const sponsorPaymentInputSchema = z.object({
  companyId: z.string().uuid(),
  amount: z.string().trim().min(1).max(32).refine((value) => parseSponsorPaymentAmount(value) !== null),
  bookedAt: z.string().refine((value) => parseIso(value) !== null),
  walletId: z.string().uuid(),
  categoryId: z.string().uuid(),
}).strict();

export type SponsorPaymentInput = z.input<typeof sponsorPaymentInputSchema>;

export function sponsorPaymentIdempotencyKey(companyId: string) {
  return `sponsor-payment:${companyId}`;
}

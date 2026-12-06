"use server";

import { z } from "zod";
import { requirePermission } from "@/lib/auth/permissions-server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const uuid = z.string().uuid();
const candidateSchema = z.object({ paymentId: uuid, query: z.string().trim().max(120), offset: z.number().int().min(0).max(2147483647) }).strict();
const linkSchema = z.object({ paymentId: uuid, transactionId: uuid }).strict();
const releaseSchema = z.object({ linkId: uuid }).strict();

type Candidate = {
  transaction_id: string; title: string; wallet_name: string; booked_at: string | null;
  amount_minor: number | string; remaining_minor: number | string;
};
export type BookingCandidate = {
  id: string; title: string; wallet: string; bookedAt: string | null; amountMinor: number; remainingMinor: number;
};

const messages: Record<string, string> = {
  FORBIDDEN: "Du darfst Beiträge nicht abgleichen.",
  BOOKING_INELIGIBLE: "Diese Buchung ist nicht mehr verfügbar.",
  BOOKING_CAPACITY: "Der freie Betrag reicht nicht mehr aus. Bitte wähle eine andere Einnahme.",
  PAYMENT_ALREADY_LINKED: "Die Zahlung wurde inzwischen zugeordnet. Öffne die Historie erneut.",
  PAYMENT_NOT_FOUND: "Die Zahlung ist nicht mehr verfügbar.",
  LINK_NOT_ACTIVE: "Die Zuordnung ist nicht mehr aktiv. Lade die Historie erneut.",
};
function failure(code?: string) {
  return { ok: false as const, error: messages[Object.keys(messages).find((key) => code?.includes(key)) ?? ""] ?? "Der Abgleich ist fehlgeschlagen. Bitte versuche es erneut." };
}

export async function listContributionBookings(input: unknown) {
  const context = await requirePermission("manageContributions").catch(() => null);
  if (!context) return failure("FORBIDDEN");
  const parsed = candidateSchema.safeParse(input);
  if (!parsed.success) return failure();
  try {
    const db = await createSupabaseServerClient();
    const { data, error } = await db.rpc("contribution_booking_candidates", {
      p_organization_id: context.organizationId, p_payment_id: parsed.data.paymentId,
      p_query: parsed.data.query, p_offset: parsed.data.offset,
    });
    if (error) return failure(error.message);
    const rows = (data ?? []) as Candidate[];
    const items: BookingCandidate[] = rows.slice(0, 25).map((row) => ({
      id: row.transaction_id, title: row.title, wallet: row.wallet_name, bookedAt: row.booked_at,
      amountMinor: Number(row.amount_minor), remainingMinor: Number(row.remaining_minor),
    }));
    if (items.some((row) => !Number.isSafeInteger(row.amountMinor) || !Number.isSafeInteger(row.remainingMinor))) return failure();
    return { ok: true as const, items, hasMore: rows.length > 25 };
  } catch { return failure(); }
}

export async function linkContributionBooking(input: unknown) {
  const context = await requirePermission("manageContributions").catch(() => null);
  if (!context) return failure("FORBIDDEN");
  const parsed = linkSchema.safeParse(input);
  if (!parsed.success) return failure();
  try {
    const db = await createSupabaseServerClient();
    const { error } = await db.rpc("link_contribution_booking", {
      p_organization_id: context.organizationId, p_payment_id: parsed.data.paymentId, p_transaction_id: parsed.data.transactionId,
    });
    return error ? failure(error.message) : { ok: true as const };
  } catch { return failure(); }
}

export async function releaseContributionBooking(input: unknown) {
  const context = await requirePermission("manageContributions").catch(() => null);
  if (!context) return failure("FORBIDDEN");
  const parsed = releaseSchema.safeParse(input);
  if (!parsed.success) return failure();
  try {
    const db = await createSupabaseServerClient();
    const { error } = await db.rpc("release_contribution_booking", { p_organization_id: context.organizationId, p_link_id: parsed.data.linkId });
    return error ? failure(error.message) : { ok: true as const };
  } catch { return failure(); }
}

import { beforeEach, describe, expect, it, vi } from "vitest";
import { linkContributionBooking, listContributionBookings, releaseContributionBooking } from "./bookings";

const { requirePermission, rpc } = vi.hoisted(() => ({ requirePermission: vi.fn(), rpc: vi.fn() }));
vi.mock("@/lib/auth/permissions-server", () => ({ requirePermission }));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: async () => ({ rpc }) }));

const paymentId = "00000000-0000-4000-8000-000000000001";
const transactionId = "00000000-0000-4000-8000-000000000002";

describe("private contribution reconciliation", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    requirePermission.mockResolvedValue({ organizationId: "verified-org" });
    rpc.mockResolvedValue({ data: [], error: null });
  });
  it("uses the current class and financial manager privilege, never client-supplied tenant or amount", async () => {
    expect((await linkContributionBooking({ paymentId, transactionId, amountMinor: 1 })).ok).toBe(false);
    expect((await linkContributionBooking({ paymentId, transactionId, organizationId: "other" })).ok).toBe(false);
    expect(rpc).not.toHaveBeenCalled();
    expect((await linkContributionBooking({ paymentId, transactionId })).ok).toBe(true);
    expect(requirePermission).toHaveBeenCalledWith("manageContributions");
    expect(rpc).toHaveBeenCalledWith("link_contribution_booking", {
      p_organization_id: "verified-org", p_payment_id: paymentId, p_transaction_id: transactionId,
    });
  });
  it("does not load or mutate allocations when permission is denied", async () => {
    requirePermission.mockRejectedValue(new Error("not allowed"));
    expect((await listContributionBookings({ paymentId, query: "", offset: 0 })).ok).toBe(false);
    expect((await linkContributionBooking({ paymentId, transactionId })).ok).toBe(false);
    expect((await releaseContributionBooking({ linkId: paymentId })).ok).toBe(false);
    expect(rpc).not.toHaveBeenCalled();
  });
  it("shows candidate capacity, not private payment details; keeps the extra row for pagination only", async () => {
    rpc.mockResolvedValue({ data: Array.from({ length: 26 }, (_, index) => ({
      transaction_id: String(index), title: "Sammelzahlung", wallet_name: "Kasse", booked_at: "2026-12-01",
      amount_minor: "3000", remaining_minor: "1000", note: "Privat",
    })), error: null });
    const result = await listContributionBookings({ paymentId, query: " Kasse ", offset: 25 });
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("Missing candidates");
    expect(result.items).toHaveLength(25);
    expect(result.hasMore).toBe(true);
    expect(result.items[0]).toEqual({ id: "0", title: "Sammelzahlung", wallet: "Kasse", bookedAt: "2026-12-01", amountMinor: 3000, remainingMinor: 1000 });
    expect(rpc).toHaveBeenCalledWith("contribution_booking_candidates", { p_organization_id: "verified-org", p_payment_id: paymentId, p_query: "Kasse", p_offset: 25 });
  });
});

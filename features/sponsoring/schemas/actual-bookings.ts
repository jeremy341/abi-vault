import { z } from "zod";

export type SponsorBooking =
  | { state: "linked" } // Workspace-visible fact; no financial data.
  | { state: "inactive" }
  | { state: "booked"; transactionId: string; amountMinor: string };

export type SponsorLedgerAccess = "restricted" | "ready" | "unavailable";

const bookingRows = z.array(z.object({
  company_id: z.string().uuid(),
  link_id: z.string().uuid(),
  transaction_id: z.string().uuid(),
  amount_minor: z.string().regex(/^[1-9]\d*$/),
}));

export function readSponsorBookings(data: unknown, failed: boolean) {
  const rows = failed || data === null ? null : bookingRows.safeParse(data);
  const access: SponsorLedgerAccess = failed ? "unavailable" : data === null ? "restricted" : rows?.success ? "ready" : "unavailable";
  const byCompany = new Map(rows?.success ? rows.data.map((row) => [row.company_id, row]) : []);

  return {
    access,
    forCompany(companyId: string, linkId: string | null): SponsorBooking | null {
      if (!linkId) return null;
      if (access !== "ready") return { state: "linked" };
      const row = byCompany.get(companyId);
      return row && row.link_id === linkId
        ? { state: "booked", transactionId: row.transaction_id, amountMinor: row.amount_minor }
        : { state: "inactive" };
    },
  };
}

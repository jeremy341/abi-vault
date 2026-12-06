import { describe, expect, it, vi } from "vitest";
import { getKassenbericht } from "./actions";

/* More than one page of bookings that all share a date, as after a busy event day. */
const bookings = vi.hoisted(() => Array.from({ length: 700 }, (_, index) => ({
  id: `tx-${String(index).padStart(4, "0")}`,
  title: "Standabrechnung",
  type: index % 2 ? "income" : "expense",
  amount_minor: index % 2 ? 460 : 215,
  booked_at: "2026-11-01",
  value_at: null,
  created_at: "2026-11-01T10:00:00Z",
  category_id: null,
  from_wallet_id: index % 2 ? null : "cash",
  to_wallet_id: index % 2 ? "cash" : null,
  created_by: "user_admin",
  origin: "manual",
  period_id: "nov",
})));

vi.mock("@/lib/supabase/server", () => {
  const from = (table: string) => {
    const filters: Record<string, unknown> = {};
    const orders: string[] = [];
    let window: [number, number] | null = null;
    const rows = () => {
      if (table === "accounting_periods") {
        return [12, 11].map((month) => ({ id: month === 12 ? "dec" : "nov", year: 2026, month, status: "open", locked_at: null, locked_by: null, lock_reason: null }));
      }
      if (table === "wallets") return [{ id: "cash", name: "Klassenkasse", opening_balance_minor: 0 }];
      if (table !== "transactions" || !window) return [];
      const wanted = (filters.period_id as string[] | string | undefined) ?? [];
      const matching = bookings.filter((row) => (Array.isArray(wanted) ? wanted.includes(row.period_id) : wanted === row.period_id));
      /* Like Postgres: rows that tie on every sort key may come back in another order each time. */
      const shift = orders.includes("id") ? 0 : (window[0] / 500) * 7;
      const ordered = [...matching.slice(shift), ...matching.slice(0, shift)];
      return ordered.slice(window[0], window[1] + 1);
    };
    const builder: Record<string, unknown> = {
      maybeSingle: async () => ({ data: table === "committees" ? { name: "Abi 2026" } : null, error: null }),
      then: (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) =>
        Promise.resolve({ data: rows(), error: null }).then(resolve, reject),
    };
    for (const method of ["select", "is", "or", "gte", "lt"]) builder[method] = () => builder;
    for (const method of ["eq", "in"]) builder[method] = (column: string, value: unknown) => { filters[column] = value; return builder; };
    builder.order = (column: string) => { orders.push(column); return builder; };
    builder.range = (first: number, last: number) => { window = [first, last]; return builder; };
    return builder;
  };
  return { createSupabaseServerClient: async () => ({ from }) };
});

vi.mock("@/lib/auth/permissions-server", () => ({
  requirePermission: async () => ({ organizationId: "org_1", clerkUserId: "user_admin", role: "admin" }),
}));

describe("Kassenbericht paging", () => {
  it("opens a month with exactly what the earlier month closed with", async () => {
    const november = await getKassenbericht({ year: 2026, month: 11 });
    const december = await getKassenbericht({ year: 2026, month: 12 });
    if (!november.ok || !december.ok) throw new Error("report failed");

    const expected = String(350 * 460 - 350 * 215);
    expect(String(november.report.registers[0]!.closingMinor)).toBe(expected);
    expect(String(december.report.registers[0]!.openingMinor)).toBe(expected);
    expect(new Set(november.report.bookings.map((booking) => booking.id)).size).toBe(700);
  });
});

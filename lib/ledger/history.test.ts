import { describe, expect, it } from "vitest";
import { balanceHistory } from "./history";

describe("balanceHistory", () => {
  const movements = [
    { date: "2026-11-24", type: "expense", amountMinor: -300, fromWalletId: "a" },
    { date: "2026-11-25", type: "income", amountMinor: 1000, toWalletId: "a" },
    { date: "2026-11-25", type: "income", amountMinor: 999, toWalletId: "other" },
    { date: "2026-11-26", type: "transfer", amountMinor: 200, fromWalletId: "a", toWalletId: "other" },
    { date: "2026-11-30", type: "income", amountMinor: 50, toWalletId: "a" },
  ];

  it("walks back from the current balance and only counts this register", () => {
    expect(balanceHistory({ walletId: "a", balanceMinor: 5050, movements, today: "2026-11-26", days: 4 })).toEqual([
      { date: "2026-11-23", balanceMinor: 4500 },
      { date: "2026-11-24", balanceMinor: 4200 },
      { date: "2026-11-25", balanceMinor: 5200 },
      { date: "2026-11-26", balanceMinor: 5000 },
    ]);
  });
});

import { describe, expect, it } from "vitest";
import { applyTransactionsToBalances } from "./balances";

const opening = new Map([
  ["a", BigInt(10000)],
  ["b", BigInt(0)],
]);

describe("applyTransactionsToBalances", () => {
  it("adds income to the receiving wallet", () => {
    const balances = applyTransactionsToBalances(opening, [
      { type: "income", amountMinor: "18550", fromWalletId: null, toWalletId: "a" },
    ]);
    expect(balances.get("a")).toBe(BigInt(28550));
  });

  it("subtracts an expense whether its amount is stored signed or unsigned", () => {
    const signed = applyTransactionsToBalances(opening, [
      { type: "expense", amountMinor: "-32000", fromWalletId: "a", toWalletId: null },
    ]);
    const unsigned = applyTransactionsToBalances(opening, [
      { type: "expense", amountMinor: "32000", fromWalletId: "a", toWalletId: null },
    ]);
    expect(signed.get("a")).toBe(BigInt(-22000));
    expect(unsigned.get("a")).toBe(BigInt(-22000));
  });

  it("moves a transfer between wallets by its magnitude", () => {
    const balances = applyTransactionsToBalances(opening, [
      { type: "transfer", amountMinor: "-2500", fromWalletId: "a", toWalletId: "b" },
    ]);
    expect(balances.get("a")).toBe(BigInt(7500));
    expect(balances.get("b")).toBe(BigInt(2500));
  });

  it("reproduces the book balance: opening + income - expenses", () => {
    const balances = applyTransactionsToBalances(new Map([["a", BigInt(0)]]), [
      { type: "income", amountMinor: "361735", fromWalletId: null, toWalletId: "a" },
      { type: "expense", amountMinor: "-604085", fromWalletId: "a", toWalletId: null },
    ]);
    expect(balances.get("a")).toBe(BigInt(-242350));
  });

  it("does not mutate the opening balances", () => {
    applyTransactionsToBalances(opening, [
      { type: "income", amountMinor: "100", fromWalletId: null, toWalletId: "a" },
    ]);
    expect(opening.get("a")).toBe(BigInt(10000));
  });
});

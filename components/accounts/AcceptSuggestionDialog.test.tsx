import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { BankSnapshot, BankSuggestion } from "./bank-types";

vi.mock("@/features/accounts/actions/bank-data", () => ({ acceptBankSuggestion: vi.fn() }));
vi.mock("@/features/receipts/actions/receipts", () => ({ uploadReceipt: vi.fn() }));

import { AcceptSuggestionDialog } from "./AcceptSuggestionDialog";

const suggestion: BankSuggestion = {
  id: "7a77f5d4-c957-4bee-9288-c3054e451e2b",
  bank_account_id: "8c44a654-e785-45d7-a5bf-580793db020a",
  amount_minor: 4500,
  currency: "EUR",
  counterparty: "Buchhandlung am Markt",
  description: "Material für den Abschluss",
  booked_at: "2026-11-24",
};

const emptySnapshot: Pick<BankSnapshot, "accounts" | "wallets" | "categories"> = {
  accounts: [],
  wallets: [],
  categories: [],
};

describe("bank suggestion booking prerequisites", () => {
  it("explains when no matching category or register is available", () => {
    const markup = renderToStaticMarkup(
      <AcceptSuggestionDialog
        suggestion={suggestion}
        snapshot={emptySnapshot}
        onClose={() => {}}
        onAccepted={() => {}}
      />,
    );

    expect(markup).toContain("Keine passende Kategorie verfügbar");
    expect(markup).toContain("Keine Kasse verfügbar");
    expect(markup).toContain("Buchung speichern");
  });
});

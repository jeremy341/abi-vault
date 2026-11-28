import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { AccessProvider } from "@/components/auth/AccessProvider";
import { FinanceSection } from "@/components/sponsoring/detail/FinanceSection";
import type { SponsorCompany } from "@/features/sponsoring/actions/sponsoring";

vi.mock("@/components/sponsoring/finance/BookPaymentDialog", () => ({
  BookPaymentDialog: () => null,
}));

const paidCompany: SponsorCompany = {
  id: "3f2b8c1e-5d44-4a8e-9f0a-1b2c3d4e5f60",
  name: "Testfirma",
  branch: "",
  contactName: "",
  contactEmail: "",
  contactPhone: "",
  website: "",
  status: "paid",
  ownerId: null,
  ownerName: null,
  askedMinor: null,
  pledgedMinor: 12500,
  nextStep: "",
  nextStepOn: "",
  notes: "",
  packageId: null,
  packageName: null,
  ledgerTransactionId: null,
  updatedAt: "2026-11-27T00:00:00.000Z",
  lastContactOn: null,
  activityCount: 0,
};

describe("FinanceSection booking permissions", () => {
  it("does not offer a write control to a finance-enabled Sponsoring viewer", () => {
    const markup = renderToStaticMarkup(
      <AccessProvider role="supervisor" permissions={["createTransactions"]} workspaces={[]}>
        <FinanceSection company={paidCompany} onChanged={() => undefined} />
      </AccessProvider>,
    );

    expect(markup).not.toContain("In Finanzen buchen");
    expect(markup).toContain("Sponsoring-Mitglied mit Finanzzugriff");
  });
});

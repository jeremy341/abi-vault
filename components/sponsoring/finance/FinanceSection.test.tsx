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
  booking: null,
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

const linked: SponsorCompany = { ...paidCompany, pledgedMinor: 50000, booking: { state: "booked", transactionId: "effective-income-id", amountMinor: "45000" } };

it("deep-links the actual effective income only for a finance-authorized viewer", () => {
  const render = (authorized: boolean) => renderToStaticMarkup(
    <AccessProvider role={authorized ? "admin" : "student"} permissions={authorized ? ["viewOperationalTransactions"] : []} workspaces={[]}>
      <FinanceSection company={linked} onChanged={() => undefined} />
    </AccessProvider>,
  );
  expect(render(true)).toContain("/dashboard/transactions?transaction=effective-income-id");
  expect(render(true)).toContain("450,00");
  expect(render(false)).not.toContain("effective-income-id");
  expect(render(false)).not.toContain("450,00");
});

it("does not offer to book a stale link or present it as income", () => {
  const markup = renderToStaticMarkup(
    <AccessProvider role="admin" permissions={["viewOperationalTransactions", "createTransactions", "sponsoring:edit"]} workspaces={[]}>
      <FinanceSection company={{ ...paidCompany, booking: { state: "inactive" } }} onChanged={() => undefined} />
    </AccessProvider>,
  );
  expect(markup).toContain("keine aktive Einnahme");
  expect(markup).not.toContain("In Finanzen buchen");
  expect(markup).not.toContain("/dashboard/transactions");
});

import { NextResponse } from "next/server";
import { bankCountrySchema } from "@/features/accounts/actions/bank-data.validation";
import { getOpenBankingProvider } from "@/lib/open-banking/provider";
import { requireBankDataAccess, safeBankText } from "../_shared";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const access = await requireBankDataAccess();
  if (!access.ok) return access.response;

  const country = bankCountrySchema.safeParse(new URL(request.url).searchParams.get("country") ?? "DE");
  if (!country.success) return NextResponse.json({ error: "INVALID_COUNTRY" }, { status: 400 });

  try {
    const banks = await getOpenBankingProvider().listBanks(country.data);
    return NextResponse.json({ banks: banks
      .filter((bank) => bank.services.some((service) => service.toUpperCase() === "AIS"))
      .map((bank) => ({
      name: safeBankText(bank.name, 120) || "Bank",
      country: bank.country,
      services: bank.services.filter((service) => service.toUpperCase() === "AIS"),
    })) }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "BANK_LIST_UNAVAILABLE" }, { status: 502 });
  }
}

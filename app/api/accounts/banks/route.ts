import { NextResponse } from "next/server";
import { bankCountrySchema } from "@/features/accounts/actions/bank-data.validation";
import { getOpenBankingProvider } from "@/lib/open-banking/provider";
import { bankErrorCode, requireBankDataAccess, safeBankText } from "../_shared";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const access = await requireBankDataAccess();
  if (!access.ok) return access.response;

  const country = bankCountrySchema.safeParse(new URL(request.url).searchParams.get("country") ?? "DE");
  if (!country.success) return NextResponse.json({ error: "INVALID_COUNTRY" }, { status: 400 });

  try {
    const banks = await getOpenBankingProvider().listBanks(country.data);
    return NextResponse.json({ banks: banks.map((bank) => ({
      name: safeBankText(bank.name, 120) || "Bank",
      country: bank.country,
    })) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const code = bankErrorCode(error);
    const setupProblem = code === "ENABLE_BANKING_NOT_CONFIGURED" || code === "ENABLE_BANKING_PRIVATE_KEY_INVALID";
    return NextResponse.json({ error: setupProblem ? code : "BANK_LIST_UNAVAILABLE" }, { status: 502 });
  }
}

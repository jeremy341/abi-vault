import "server-only";

import { isLocalMode } from "@/lib/auth/local";
import { EnableBankingProvider } from "./enable-banking";
import { FakeProvider } from "./fake-provider";
import type { OpenBankingProvider } from "./types";

export function isBankDataEnabled() {
  return process.env.ABI_VAULT_BANK_DATA_ENABLED === "true";
}

export function getOpenBankingProvider(): OpenBankingProvider {
  if (process.env.ABI_VAULT_BANK_PROVIDER === "fake" || isLocalMode()) return new FakeProvider();
  return new EnableBankingProvider();
}

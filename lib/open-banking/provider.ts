import "server-only";

import { isLocalMode } from "@/lib/auth/local";
import { EnableBankingProvider } from "./enable-banking";
import { FakeProvider } from "./fake-provider";
import type { OpenBankingProvider } from "./types";

export function isBankDataEnabled() {
  return process.env.ABI_VAULT_BANK_DATA_ENABLED === "true";
}

export function getOpenBankingProvider(): OpenBankingProvider {
  const configured = process.env.ABI_VAULT_BANK_PROVIDER;
  /* Local mode has no sign-in, so it only talks to a real bank when that is asked for by name. */
  if (configured === "fake" || (isLocalMode() && configured !== "enable_banking")) return new FakeProvider();
  return new EnableBankingProvider();
}

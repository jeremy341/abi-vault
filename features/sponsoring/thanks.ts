import type { SponsorActivity, SponsorCompany } from "@/features/sponsoring/types";

/**
 * There is no "bedankt" field. A company counts as thanked when an entry in its history starts
 * with "Danke", or with the template text Abi Vault writes ("Vorlage „Danke …“ verschickt").
 */
const THANKED = /^(?:vorlage\s+[„"“]?)?danke/i;

export const isThanksEntry = (summary: string) => THANKED.test(summary.trim());

/** What the "Schon bedankt" button writes down. */
export const THANKS_DONE_SUMMARY = "Danke gesagt (ohne Abi Vault).";

/** Companies that paid and have not been thanked yet. Booked in Finanzen or not does not matter. */
export function thanksDue(companies: ReadonlyArray<SponsorCompany>, activities: ReadonlyArray<Pick<SponsorActivity, "companyId" | "summary">>) {
  const thanked = new Set(activities.filter((item) => isThanksEntry(item.summary)).map((item) => item.companyId));
  return companies
    .filter((company) => company.status === "paid" && !thanked.has(company.id))
    .sort((left, right) => left.name.localeCompare(right.name, "de"));
}

export type MessagePurpose = "thanks" | "followup";

const KEYWORDS: Record<MessagePurpose, RegExp> = { thanks: /dank/i, followup: /nachfass|erinner/i };

/** The template whose name fits what the person wants to write. Null when none does. */
export function templateFor<T extends { name: string }>(templates: ReadonlyArray<T>, purpose: MessagePurpose) {
  return templates.find((template) => KEYWORDS[purpose].test(template.name)) ?? null;
}

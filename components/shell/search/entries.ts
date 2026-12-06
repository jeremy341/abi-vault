import { Building2, Contact, ReceiptText, Target, Wallet, Users } from "lucide-react";
import { SEARCH_GROUPS, type SearchGroup } from "@/features/search/results";
import type { Command } from "../commands";

const icons = {
  booking: Wallet,
  receipt: ReceiptText,
  company: Building2,
  contact: Contact,
  goal: Target,
  person: Users,
};

export function dataGroups(groups: readonly SearchGroup[]) {
  return groups.map(({ kind, hits }) => ({
    label: SEARCH_GROUPS[kind],
    entries: hits.map((hit) => ({
      command: {
        id: kind + ":" + hit.id,
        group: "Gefunden",
        label: hit.label,
        href: hit.href,
        icon: icons[kind],
      } satisfies Command,
      detail: hit.detail,
      date: hit.date,
      amountMinor: hit.amountMinor,
    })),
  }));
}

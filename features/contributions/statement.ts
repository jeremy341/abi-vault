/*
 * The "Beitragsübersicht" of one person as a text: every contribution with its payments, so that
 * parents or the person can see what is paid and what is open. Abi Vault sends nothing; the text
 * is copied or shared. It has no internal notes: reasons for a waiver and payment notes stay out.
 */
import type { ContributionDue, ContributionPayment } from "@/features/contributions/actions/contributions";
import { dueDatePhrase } from "@/features/contributions/reminders";
import { formatEuro } from "@/lib/ledger/format";
import { formatGermanDate } from "@/lib/ui/calendar";

const METHODS = { cash: "Bar", transfer: "Überweisung", other: "Sonstiges" } as const;

export function personStatement({ dues, payments, today }: {
  dues: ReadonlyArray<ContributionDue>;
  payments: ReadonlyArray<ContributionPayment>;
  today: string;
}) {
  if (!dues.length) return "";
  const sorted = [...dues].sort((left, right) => left.dueOn.localeCompare(right.dueOn) || left.planTitle.localeCompare(right.planTitle, "de"));
  const paidTotal = sorted.reduce((sum, due) => sum + due.paidAmountMinor, 0);
  const openTotal = sorted.reduce((sum, due) => sum + due.openAmountMinor, 0);

  const blocks = sorted.map((due) => {
    const own = payments
      .filter((payment) => payment.dueId === due.dueId && !payment.voidedAt)
      .sort((left, right) => left.paidOn.localeCompare(right.paidOn));
    const lines = [due.planTitle];
    if (due.status === "erlassen") {
      lines.push("Erlassen: Dafür muss nichts bezahlt werden.");
      return lines.join("\n");
    }
    lines.push(`Beitrag: ${formatEuro(due.dueAmountMinor)}, fällig am ${formatGermanDate(due.dueOn)}`);
    lines.push(`Bezahlt: ${formatEuro(due.paidAmountMinor)}`);
    for (const payment of own) lines.push(`  • ${formatGermanDate(payment.paidOn)}, ${METHODS[payment.method]}: ${formatEuro(payment.amountMinor)}`);
    if (due.openAmountMinor > 0) {
      lines.push(`Noch offen: ${formatEuro(due.openAmountMinor)}. Der Beitrag ${dueDatePhrase(due.dueOn, today)}.`);
      if (due.planDescription?.trim()) lines.push(`Hinweis zur Zahlung: ${due.planDescription.trim()}`);
    } else {
      lines.push("Alles bezahlt.");
      if (due.paidAmountMinor > due.dueAmountMinor) lines.push(`Mehr bezahlt als nötig: ${formatEuro(due.paidAmountMinor - due.dueAmountMinor)}`);
    }
    return lines.join("\n");
  });

  return [
    `Beitragsübersicht für ${sorted[0].personName}`,
    `Stand: ${formatGermanDate(today)}`,
    "",
    blocks.join("\n\n"),
    "",
    `Zusammen: ${formatEuro(paidTotal)} bezahlt, ${formatEuro(openTotal)} offen.`,
  ].join("\n");
}

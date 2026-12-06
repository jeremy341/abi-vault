/*
 * Ready-to-paste German payment reminders. Abi Vault sends nothing: a person copies or shares
 * the text. The version for a whole group names nobody unless the finance team asks for names.
 */
import type { ContributionDue } from "@/features/contributions/actions/contributions";
import { peopleWithOpenDues } from "@/features/contributions/overview";
import { formatEuro } from "@/lib/ledger/format";
import { formatGermanDate } from "@/lib/ui/calendar";

export function dueDatePhrase(dueOn: string, today: string) {
  if (dueOn === today) return "ist heute fällig";
  return dueOn < today ? `war am ${formatGermanDate(dueOn)} fällig` : `ist am ${formatGermanDate(dueOn)} fällig`;
}

/** The first name where the display name clearly has one, otherwise the name as it is. */
function greetingName(personName: string) {
  const name = personName.trim();
  if (!name || name.includes("@")) return "";
  if (name.includes(",")) return name.split(",")[1]?.trim().split(/\s+/)[0] || name;
  return name.split(/\s+/)[0];
}

const hint = (description: string | null) => (description?.trim() ? `Hinweis: ${description.trim()}` : "");

/** For one person, covering every open due that is passed in. */
export function personReminder(dues: ReadonlyArray<ContributionDue>, today: string) {
  const open = dues.filter((due) => due.openAmountMinor > 0);
  if (!open.length) return "";
  const name = greetingName(open[0].personName);
  const body = open.length === 1
    ? [
      `kurze Erinnerung an den Beitrag „${open[0].planTitle}“: Bei dir sind noch ${formatEuro(open[0].openAmountMinor)} offen. Der Beitrag ${dueDatePhrase(open[0].dueOn, today)}.`,
      ...(open[0].paidAmountMinor > 0 ? [`Bereits bezahlt: ${formatEuro(open[0].paidAmountMinor)} von ${formatEuro(open[0].dueAmountMinor)}.`] : []),
      ...(hint(open[0].planDescription) ? [hint(open[0].planDescription)] : []),
    ]
    : [
      "kurze Erinnerung an deine offenen Beiträge:",
      ...open.flatMap((due) => [
        `• ${due.planTitle}: ${formatEuro(due.openAmountMinor)} (${dueDatePhrase(due.dueOn, today)})`,
        ...(hint(due.planDescription) ? [`  ${hint(due.planDescription)}`] : []),
      ]),
      `Zusammen: ${formatEuro(open.reduce((sum, due) => sum + due.openAmountMinor, 0))}`,
    ];
  return [name ? `Hallo ${name},` : "Hallo,", "", ...body, "", "Falls du schon bezahlt hast, sag bitte kurz Bescheid. Danke!"].join("\n");
}

/** For a class chat: what is due, without a single name or personal amount. */
export function classReminder(dues: ReadonlyArray<ContributionDue>, today: string) {
  const plans = new Map<string, ContributionDue[]>();
  for (const due of dues) {
    if (due.openAmountMinor <= 0) continue;
    plans.set(due.planId, [...(plans.get(due.planId) ?? []), due]);
  }
  if (!plans.size) return "";
  const lines = [...plans.values()]
    .sort((left, right) => left[0].dueOn.localeCompare(right[0].dueOn))
    .flatMap((list) => [
      `Beitrag „${list[0].planTitle}“ (${formatEuro(list[0].planAmountMinor)} pro Person) ${dueDatePhrase(list[0].dueOn, today)}.`,
      ...(hint(list[0].planDescription) ? [hint(list[0].planDescription)] : []),
    ]);
  return ["Hallo zusammen,", "", ...lines, "", "Wer schon vollständig bezahlt hat, kann diese Nachricht ignorieren. Danke!"].join("\n");
}

/** For the finance team only: every open amount with its name. */
export function openList(dues: ReadonlyArray<ContributionDue>, today: string) {
  const people = peopleWithOpenDues(dues);
  if (!people.length) return "";
  const plans = new Set(people.flatMap((person) => person.dues.map((due) => due.planTitle)));
  return [
    `Offene Beiträge, Stand ${formatGermanDate(today)}${plans.size === 1 ? `: ${[...plans][0]}` : ""}`,
    "",
    ...people.map((person) => `• ${person.personName}: ${formatEuro(person.openMinor)}${plans.size > 1 ? ` (${person.dues.map((due) => due.planTitle).join(", ")})` : ""}`),
    "",
    `Zusammen: ${formatEuro(people.reduce((sum, person) => sum + person.openMinor, 0))}`,
  ].join("\n");
}

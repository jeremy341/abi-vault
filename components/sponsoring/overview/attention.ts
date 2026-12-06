import type { SponsorCompany } from "@/features/sponsoring/types";

/** After this many days without a contact an open conversation counts as gone quiet. */
export const QUIET_AFTER_DAYS = 14;

export type AttentionReason = "overdue" | "due" | "quiet" | "unplanned" | "unbooked" | "unpaid";

export type AttentionItem = {
  company: SponsorCompany;
  reason: AttentionReason;
  /** Days overdue, days until due, or days since the last contact. Null when there is no day to count from. */
  days: number | null;
};

const ORDER: Record<AttentionReason, number> = { overdue: 0, due: 1, quiet: 2, unplanned: 3, unbooked: 4, unpaid: 5 };
const TALKING = new Set(["contacted", "replied", "negotiating"]);

function dayNumber(iso: string) {
  const [year, month, day] = iso.split("-").map(Number);
  return Date.UTC(year, month - 1, day) / 86_400_000;
}

function classify(company: SponsorCompany, today: string): Omit<AttentionItem, "company"> | null {
  if (company.status === "paid") return company.booking && company.booking.state !== "inactive" ? null : { reason: "unbooked", days: null };
  if (company.status === "pledged") return { reason: "unpaid", days: null };
  if (company.status === "declined") return null;

  const until = company.nextStepOn ? dayNumber(company.nextStepOn) - dayNumber(today) : null;
  if (until !== null && until < 0) return { reason: "overdue", days: -until };
  if (until !== null && until <= 7) return { reason: "due", days: until };
  /* A step planned further out means somebody has it in hand. */
  if (until !== null || !TALKING.has(company.status)) return null;

  const silent = company.lastContactOn ? dayNumber(today) - dayNumber(company.lastContactOn) : null;
  if (silent === null || silent >= QUIET_AFTER_DAYS) return { reason: "quiet", days: silent };
  return company.nextStep ? null : { reason: "unplanned", days: null };
}

/** What somebody should look at this week, most urgent first. Each company appears once. */
export function attentionItems(companies: ReadonlyArray<SponsorCompany>, today: string): AttentionItem[] {
  return companies
    .flatMap((company) => {
      const found = classify(company, today);
      return found ? [{ company, ...found }] : [];
    })
    .sort((left, right) => {
      if (left.reason !== right.reason) return ORDER[left.reason] - ORDER[right.reason];
      const days = (item: AttentionItem) => item.days ?? Number.MAX_SAFE_INTEGER;
      const byDays = left.reason === "due" ? days(left) - days(right) : days(right) - days(left);
      return byDays || left.company.name.localeCompare(right.company.name, "de");
    });
}

export function attentionLabel({ reason, days }: AttentionItem) {
  if (reason === "overdue") return days === 1 ? "1 Tag überfällig" : `${days} Tage überfällig`;
  if (reason === "due") return days === 0 ? "Heute fällig" : days === 1 ? "Morgen fällig" : `In ${days} Tagen fällig`;
  if (reason === "quiet") return days === null ? "Noch kein Kontakt eingetragen" : `Seit ${days} Tagen kein Kontakt`;
  if (reason === "unplanned") return "Kein nächster Schritt geplant";
  if (reason === "unbooked") return "Bezahlt, noch nicht in Finanzen verknüpft";
  return "Zugesagt, Zahlung offen";
}

export type SetupStep = {
  key: "goal" | "packages" | "company" | "template";
  title: string;
  detail: string;
  done: boolean;
};

/** The order a new Sponsoring team sets itself up in. A step whose state is unknown is left out. */
export function setupSteps(state: { hasGoal: boolean | null; packageCount: number; companyCount: number; templateCount: number | null }): SetupStep[] {
  return [
    ...(state.hasGoal === null ? [] : [{ key: "goal" as const, title: "Ziel festlegen", detail: "Wie viel wollt ihr bis wann zusammenbekommen?", done: state.hasGoal }]),
    { key: "packages" as const, title: "Pakete anlegen", detail: "Was bekommt eine Firma für welchen Beitrag?", done: state.packageCount > 0 },
    { key: "company" as const, title: "Erste Firma eintragen", detail: "Wen wollt ihr anfragen und wer kümmert sich?", done: state.companyCount > 0 },
    ...(state.templateCount === null ? [] : [{ key: "template" as const, title: "Anschreiben vorbereiten", detail: "Eine Vorlage füllt Firma und Ansprechperson selbst aus.", done: state.templateCount > 0 }]),
  ];
}

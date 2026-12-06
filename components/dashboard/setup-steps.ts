/*
 * "Erste Schritte": what a new class still has to set up. Plain data and plain functions, so the
 * rules are testable. The counts come from the server (features/finance/actions/setup.ts); this
 * file decides which steps exist for a role, which are done and where each one leads.
 */
import type { FinancePermission } from "@/features/auth/permissions";

/** A count that could not be read is `null`: its step is left out rather than guessed. */
export type SetupCounts = {
  /** Active cash registers. */
  wallets: number | null;
  /** True when a register was opened with money in it. */
  openingBalance: boolean | null;
  /** Booked income. */
  income: number | null;
  receipts: number | null;
  /** Goals that are not archived. */
  goals: number | null;
  /** Contribution plans that are not archived. */
  contributionPlans: number | null;
  /** Active members including the viewer; read for admins only. */
  members: number | null;
};

export type SetupStepId = "wallet" | "income" | "receipt" | "goal" | "contributions" | "invite";

export type SetupStep = {
  id: SetupStepId;
  title: string;
  /** One plain sentence: why this step matters. */
  why: string;
  /** Label of the button that leads to the action. */
  action: string;
  href: string;
  done: boolean;
};

type Definition = {
  id: SetupStepId;
  permission: FinancePermission;
  title: string;
  why: string;
  action: string;
  href: (counts: SetupCounts) => string;
  done: (counts: SetupCounts) => boolean | null;
};

/* The order is the sensible order: nothing can be booked before a register exists.
   Counting the cash is not a step: "Zu erledigen" already asks for it, and for good, for every register. */
const DEFINITIONS: readonly Definition[] = [
  {
    id: "wallet",
    permission: "manageWallets",
    title: "Klassenkasse anlegen",
    why: "Ohne Kasse gibt es nichts, worauf ihr Einnahmen und Ausgaben buchen könnt.",
    action: "Kasse hinzufügen",
    href: () => "/dashboard/funds",
    done: (counts) => (counts.wallets === null ? null : counts.wallets > 0),
  },
  {
    id: "income",
    permission: "createTransactions",
    title: "Erste Einnahme eintragen",
    why: "Liegt schon Geld in der Kasse, tragt es als Einnahme ein, damit der Kassenbestand von Anfang an stimmt.",
    action: "Einnahme erfassen",
    href: () => "/dashboard/transactions?neu=1",
    done: (counts) => (counts.income === null || counts.openingBalance === null ? null : counts.income > 0 || counts.openingBalance),
  },
  {
    id: "receipt",
    permission: "uploadReceipts",
    title: "Ersten Beleg hochladen",
    why: "Ein Foto der Rechnung zeigt später, wofür das Geld ausgegeben wurde.",
    action: "Beleg hochladen",
    href: () => "/dashboard/receipts?neu=1",
    done: (counts) => (counts.receipts === null ? null : counts.receipts > 0),
  },
  {
    id: "goal",
    permission: "manageGoals",
    title: "Sparziel anlegen",
    why: "Ein Ziel sagt allen, wofür ihr sammelt und wie weit ihr schon seid.",
    action: "Ziel hinzufügen",
    href: () => "/dashboard/goals",
    done: (counts) => (counts.goals === null ? null : counts.goals > 0),
  },
  {
    id: "contributions",
    permission: "manageContributions",
    title: "Beiträge planen",
    why: "So seht ihr, wer wie viel zahlen soll und wer noch offen ist.",
    action: "Beitragsplan anlegen",
    href: () => "/dashboard/contributions",
    done: (counts) => (counts.contributionPlans === null ? null : counts.contributionPlans > 0),
  },
  {
    id: "invite",
    permission: "manageMemberships",
    title: "Komitee einladen",
    why: "Wer mithelfen soll, braucht einen eigenen Zugang, damit jede Buchung zu einer Person gehört.",
    action: "Person einladen",
    href: () => "/dashboard/people",
    /* The viewer is always one of the members. */
    done: (counts) => (counts.members === null ? null : counts.members > 1),
  },
];

export type SetupChecklist = {
  steps: SetupStep[];
  doneCount: number;
  total: number;
  /** Every step the role could do is done, and every count was readable. */
  complete: boolean;
  /** The next open step: the one to do now. */
  nextId: SetupStepId | null;
};

const EMPTY: SetupChecklist = { steps: [], doneCount: 0, total: 0, complete: false, nextId: null };

/**
 * The steps this role can actually carry out. A step the role may not do, or whose count could
 * not be read, is not listed, so nobody is sent to a button they cannot use. A role without
 * any step (students) gets an empty list that is never "complete".
 */
export function buildSetupChecklist(counts: SetupCounts | null, can: (permission: FinancePermission) => boolean): SetupChecklist {
  if (!counts) return EMPTY;
  const allowed = DEFINITIONS.filter((definition) => can(definition.permission));
  if (!allowed.length) return EMPTY;
  const steps: SetupStep[] = [];
  let unreadable = false;
  for (const definition of allowed) {
    const done = definition.done(counts);
    if (done === null) {
      unreadable = true;
      continue;
    }
    steps.push({ id: definition.id, title: definition.title, why: definition.why, action: definition.action, href: definition.href(counts), done });
  }
  const doneCount = steps.filter((step) => step.done).length;
  return {
    steps,
    doneCount,
    total: steps.length,
    complete: !unreadable && steps.length > 0 && doneCount === steps.length,
    nextId: steps.find((step) => !step.done)?.id ?? null,
  };
}

/** "3 von 7 erledigt" */
export function progressText(checklist: Pick<SetupChecklist, "doneCount" | "total">) {
  return `${checklist.doneCount} von ${checklist.total} erledigt`;
}

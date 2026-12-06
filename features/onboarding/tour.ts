import type { AppRole, Permission } from "@/features/auth/permissions";
import type { WorkspaceKey } from "@/features/workspaces/registry";

/*
 * The steps of the welcome tour ("Willkommens-Rundgang"). One pure function decides which
 * steps a person gets, from what they may do, not from a guess about their job. So the tour
 * never points at a page the person cannot open, and never mentions one they must not know about.
 * Written in plain German for 15 to 19 year olds: "du" for the reader, "ihr" for the class.
 */

export type TourViewer = {
  role: AppRole | null;
  can: (permission: Permission) => boolean;
  /** The workspaces the person may enter (Finanzen first). */
  workspaces: ReadonlyArray<{ key: WorkspaceKey }>;
  /** Section names the person sees in Finanzen, in the order of the menu. Used to tell students what they see. */
  visibleSectionLabels?: ReadonlyArray<string>;
};

/** Which drawing a step shows. The drawings live in components/onboarding. */
export type TourPictureSpec =
  | { kind: "flow" }
  | { kind: "booking" }
  | { kind: "receipt" }
  | { kind: "roles"; you: "admin" | "supervisor" }
  | { kind: "view"; visible: ReadonlyArray<string>; hidden: ReadonlyArray<string> }
  | { kind: "goals" }
  | { kind: "sponsoring"; level: SponsoringLevel }
  | { kind: "where" };

export type SponsoringLevel = "viewer" | "member" | "lead";

export type TourStep = {
  id: string;
  picture: TourPictureSpec;
  title: string;
  /** Two short sentences. */
  text: string;
  /** "Zeig mir": only for a page the person may open. */
  go?: { href: string; /** What the button leads to, for screen readers: "die Buchungen". */ target: string };
};

export const HELP_HREF = "/dashboard/help";

/** What a person may do in Sponsoring, read from their permissions and not from a role name. */
export function sponsoringLevel(can: TourViewer["can"]): SponsoringLevel | null {
  if (!can("sponsoring:view")) return null;
  if (can("sponsoring:team")) return "lead";
  return can("sponsoring:edit") ? "member" : "viewer";
}

const SPONSORING_TEXT: Record<SponsoringLevel, { title: string; text: string }> = {
  lead: {
    title: "Du leitest Sponsoring",
    text: "Du legst Ziel und Pakete fest, verwaltest das Team und kannst Firmen archivieren. Alles andere darfst du wie ein Mitglied.",
  },
  member: {
    title: "Du arbeitest bei Sponsoring mit",
    text: "Du darfst Firmen und Kontakte anlegen und ändern. Ziel, Pakete und Team verwaltet die Leitung.",
  },
  viewer: {
    title: "Du kannst Sponsoring ansehen",
    text: "Du siehst alle Firmen und Pakete, ändern kannst du nichts. Wenn du mitarbeiten möchtest, frag die Leitung.",
  },
};

/** "A, B und C". */
export function joinGerman(items: ReadonlyArray<string>) {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} und ${items[items.length - 1]}`;
}

function sponsoringStep(can: TourViewer["can"]): TourStep[] {
  const level = sponsoringLevel(can);
  if (!level) return [];
  return [{
    id: "sponsoring",
    picture: { kind: "sponsoring", level },
    ...SPONSORING_TEXT[level],
    go: { href: "/dashboard/w/sponsoring", target: "Sponsoring" },
  }];
}

const WELCOME: TourStep = {
  id: "welcome",
  picture: { kind: "flow" },
  title: "Willkommen bei Abi Vault",
  text: "Abi Vault ist die gemeinsame Kasse eurer Klasse. Hier steht, woher das Geld kam und wofür es ausgegeben wurde.",
};

function whereStep(helpFirst: boolean): TourStep {
  return {
    id: "where",
    picture: { kind: "where" },
    title: "Hier findest du alles",
    text: helpFirst
      ? "Alle Seiten liegen im Menü, am Handy unter „Mehr“. Unter „Hilfe und Rundgang“ gibt es Erklärungen und diesen Rundgang noch einmal."
      : "Alle Seiten liegen im Menü, am Handy unter „Mehr“. Die Suche findet jede Seite, und unter „Hilfe und Rundgang“ startest du diesen Rundgang neu.",
    go: { href: HELP_HREF, target: "die Hilfe" },
  };
}

function committeeSteps({ role, can, workspaces }: TourViewer): TourStep[] {
  const steps: TourStep[] = [WELCOME];
  steps.push({
    id: "bookings",
    picture: { kind: "booking" },
    title: "Jede Buchung ist eine Einnahme oder eine Ausgabe",
    text: "Kommt Geld rein, erfasst du eine Einnahme. Geht Geld raus, erfasst du eine Ausgabe.",
    ...(can("viewTransparency") ? { go: { href: "/dashboard/transactions", target: "die Buchungen" } } : {}),
  });
  steps.push({
    id: "receipts",
    picture: { kind: "receipt" },
    title: "Zu jeder Ausgabe gehört ein Beleg",
    text: "Mach ein Foto vom Kassenzettel und lade es hoch. So kann später jede Person nachsehen, wofür das Geld ausgegeben wurde.",
    ...(can("viewReceipts") ? { go: { href: "/dashboard/receipts", target: "die Belege" } } : {}),
  });
  steps.push({
    id: "roles",
    picture: { kind: "roles", you: role === "admin" ? "admin" : "supervisor" },
    title: "Wer darf was?",
    text: role === "admin"
      ? "Du bist Admin: Du richtest Zugänge ein und schließt Monate ab. Das Finanzteam bucht, alle anderen in der Klasse sehen die Zahlen nur."
      : "Du gehörst zum Finanzteam: Du buchst und lädst Belege hoch. Admins richten Zugänge ein und schließen Monate ab, alle anderen in der Klasse sehen die Zahlen nur.",
  });
  if (workspaces.some((workspace) => workspace.key === "sponsoring")) steps.push(...sponsoringStep(can));
  steps.push(whereStep(true));
  return steps;
}

function studentSteps({ can, workspaces, visibleSectionLabels }: TourViewer): TourStep[] {
  const visible = (visibleSectionLabels ?? []).filter((label) => label !== "Übersicht");
  const hidden = [!can("viewReceipts") ? "Belege" : null, !can("viewOperationalTransactions") ? "Kassen" : null].filter((label): label is string => label !== null);
  const steps: TourStep[] = [{
    ...WELCOME,
    text: "Hier siehst du, wie viel Geld eure Klasse hat und wofür es ausgegeben wird. Du kannst alles ansehen, aber nichts ändern.",
  }];
  steps.push({
    id: "view",
    picture: { kind: "view", visible, hidden },
    title: "Das siehst du, und das nicht",
    text: `${visible.length ? `Du siehst ${joinGerman(["Übersicht", ...visible])}.` : "Du siehst die Übersicht."}${hidden.length ? " Private Belege und die Kassen sehen nur die, die das Geld verwalten, damit nichts Privates offenliegt." : ""}`,
    go: { href: "/dashboard", target: "die Übersicht" },
  });
  steps.push({
    id: "bookings",
    picture: { kind: "booking" },
    title: "Einnahmen und Ausgaben",
    text: "Jede Buchung ist eine Einnahme oder eine Ausgabe. Bei den Buchungen siehst du, wofür das Geld ausgegeben wurde.",
    ...(can("viewTransparency") ? { go: { href: "/dashboard/transactions", target: "die Buchungen" } } : {}),
  });
  if (can("viewGoals")) {
    steps.push({
      id: "goals",
      picture: { kind: "goals" },
      title: "Wofür spart eure Klasse?",
      text: "Unter Planung siehst du eure Ziele und wie weit ihr schon seid. Bei den Beiträgen siehst du deinen eigenen Beitrag.",
      go: { href: "/dashboard/goals", target: "die Ziele" },
    });
  }
  if (workspaces.some((workspace) => workspace.key === "sponsoring")) steps.push(...sponsoringStep(can));
  steps.push(whereStep(false));
  return steps;
}

/** The steps for this person, 4 to 6 of them. Nobody without a class role gets a tour. */
export function tourSteps(viewer: TourViewer): TourStep[] {
  if (viewer.role === "admin" || viewer.role === "supervisor") return committeeSteps(viewer);
  if (viewer.role === "student") return studentSteps(viewer);
  return [];
}

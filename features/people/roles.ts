import { hasPermission, type AppRole, type FinancePermission } from "@/features/auth/permissions";

/*
 * The one place that says, in plain German, what each class role is and may do.
 * Personen, the role dialog, the invitation text and the change log all read from here.
 * Every "darf" claim is checked against `hasPermission` in roles.test.ts, so the words cannot drift
 * away from the real rules.
 */

export type RoleInfo = {
  /** Short word for lists and badges. */
  label: string;
  /** Heading of the group on the Personen page. */
  groupTitle: string;
  /** One sentence: what this role may do. */
  summary: string;
};

export const ROLE_INFO: Record<AppRole, RoleInfo> = {
  admin: {
    label: "Admin",
    groupTitle: "Admins",
    summary: "Verwalten alles: Buchungen, Belege, Monatsabschluss, Personen und Einstellungen.",
  },
  supervisor: {
    label: "Finanzteam",
    groupTitle: "Finanzteam",
    summary: "Tragen Einnahmen und Ausgaben ein und prüfen Belege. Personen verwalten und Monate abschließen dürfen sie nicht.",
  },
  student: {
    label: "Mitglieder",
    groupTitle: "Mitglieder",
    summary: "Schauen nur zu: Sie sehen Ziele, Summen und freigegebene Ausgaben, aber ändern nichts.",
  },
};

/** Singular, for "Aus Admin wird Finanzteam" and for the invitation text. */
export const ROLE_LABEL: Record<AppRole, string> = {
  admin: "Admin",
  supervisor: "Finanzteam",
  student: "Mitglied",
};

export const ROLE_ORDER: ReadonlyArray<AppRole> = ["admin", "supervisor", "student"];

/** Things a person can be allowed to do, worded the way the class says it. */
export const CAPABILITIES: ReadonlyArray<{ permission: FinancePermission; text: string }> = [
  { permission: "viewTransparency", text: "Ziele und Summen ansehen" },
  { permission: "createTransactions", text: "Einnahmen und Ausgaben eintragen" },
  { permission: "reviewReceipts", text: "Belege prüfen" },
  { permission: "manageWallets", text: "Kassen anlegen und zählen" },
  { permission: "manageGoals", text: "Ziele pflegen" },
  { permission: "lockPeriods", text: "Monate abschließen" },
  { permission: "manageMemberships", text: "Personen einladen und Zugänge sperren" },
  { permission: "manageFinanceControls", text: "Prüfregeln und Einstellungen ändern" },
];

export function canDo(role: AppRole) {
  return CAPABILITIES.filter((item) => hasPermission(role, item.permission)).map((item) => item.text);
}

export function cannotDo(role: AppRole) {
  return CAPABILITIES.filter((item) => !hasPermission(role, item.permission)).map((item) => item.text);
}

/** What changes for a person whose role changes: what they gain and what they lose. */
export function roleChangeEffect(from: AppRole, to: AppRole) {
  const before = new Set(canDo(from));
  const after = new Set(canDo(to));
  return {
    gains: [...after].filter((text) => !before.has(text)),
    loses: [...before].filter((text) => !after.has(text)),
  };
}

/** "A, B und C". */
export function joinWords(items: ReadonlyArray<string>) {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} und ${items[items.length - 1]}`;
}

/** The role a person can be changed to from here. Today the app moves people between Admin and Finanzteam. */
export function nextRoleFor(role: AppRole): "admin" | "supervisor" {
  return role === "admin" ? "supervisor" : "admin";
}

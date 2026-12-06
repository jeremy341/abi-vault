import { ArrowDownLeft, ArrowUpRight, Banknote, Building2, Play, ReceiptText, Target, Upload, type LucideIcon } from "lucide-react";
import { helpEntry, visibleSections, workspaceNavigation, type NavViewer } from "@/components/presentation/navigation";
import type { Permission } from "@/features/auth/permissions";
import { WORKSPACE_NAMES, type WorkspaceKey } from "@/features/workspaces/registry";

/* What quick search can offer. Plain data and plain functions, so the rules are testable. */

export type ViewAction = "privacy" | "theme" | "sidebar" | "tour";

export type Command = {
  id: string;
  group: "Aktionen" | "Seiten" | "Ansicht" | "Hilfe" | "Gefunden";
  label: string;
  /** Where it lives, shown beside the label and searched too. */
  detail?: string;
  icon: LucideIcon;
  keywords?: string;
  href?: string;
  /**
   * For a page without an address for its dialog: quick search opens the page and presses the
   * page's own button with one of these names. The page keeps deciding whether it is allowed.
   */
  press?: readonly string[];
  run?: ViewAction;
};

type QuickAction = {
  id: string; label: string; detail: string; icon: LucideIcon; keywords: string;
  /** `?neu=` is the pages' own "open the form" address; they remove it again. */
  href: string;
  press?: readonly string[];
  permission: Permission;
  feature?: "reimbursements";
};

export const QUICK_ACTIONS: readonly QuickAction[] = [
  { id: "income", label: "Einnahme erfassen", detail: "Buchungen", icon: ArrowDownLeft, keywords: "transaktion erfassen neue buchung", href: "/dashboard/transactions?neu=1", permission: "createTransactions" },
  { id: "expense", label: "Ausgabe erfassen", detail: "Buchungen", icon: ArrowUpRight, keywords: "transaktion erfassen neue buchung", href: "/dashboard/transactions?neu=ausgabe", permission: "createTransactions" },
  { id: "receipt", label: "Beleg hochladen", detail: "Belege", icon: Upload, keywords: "quittung rechnung foto hinzufügen", href: "/dashboard/receipts?neu=1", permission: "uploadReceipts" },
  { id: "reimbursement", label: "Erstattung beantragen", detail: "Buchungen", icon: ReceiptText, keywords: "auslage geld zurück antrag", href: "/dashboard/reimbursements?neu=1", permission: "viewReimbursements", feature: "reimbursements" },
  { id: "cash-count", label: "Kasse zählen", detail: "Kassen", icon: Banknote, keywords: "kassensturz bargeld prüfen", href: "/dashboard/funds", press: ["Kasse zählen"], permission: "manageWallets" },
  { id: "goal", label: "Ziel hinzufügen", detail: "Planung", icon: Target, keywords: "neues sparziel anlegen", href: "/dashboard/goals", press: ["Ziel hinzufügen"], permission: "manageGoals" },
  { id: "company", label: "Firma hinzufügen", detail: "Sponsoring", icon: Building2, keywords: "neuer sponsor anlegen", href: "/dashboard/w/sponsoring/companies", press: ["Firma hinzufügen"], permission: "sponsoring:edit" },
];

/** Every page and action the viewer may open, in the workspaces they can enter. */
export function pageCommands(workspaces: ReadonlyArray<WorkspaceKey>, viewer: NavViewer): Command[] {
  const allowed = QUICK_ACTIONS.filter((action) => viewer.can(action.permission) && (action.feature !== "reimbursements" || viewer.showReimbursements));
  const actions: Command[] = allowed.map((action) => ({
    id: `action:${action.id}`, group: "Aktionen", label: action.label, detail: action.detail, icon: action.icon, keywords: action.keywords, href: action.href, press: action.press,
  }));
  const keys = workspaces.length ? workspaces : (Object.keys(workspaceNavigation) as WorkspaceKey[]).slice(0, 1);
  const pages: Command[] = keys.flatMap((workspace) => visibleSections(workspace, viewer).flatMap((section) => section.tabs.flatMap((tab) => {
    const trail = [...new Set([WORKSPACE_NAMES[workspace], section.label])].filter((part) => part !== tab.label);
    const entry: Command = { id: tab.href, group: "Seiten", label: tab.label, detail: trail.join(" · "), icon: tab.icon, keywords: tab.keywords, href: tab.href };
    const below: Command[] = (tab.pages ?? []).map((page) => ({
      id: page.href, group: "Seiten", label: page.label, detail: [...trail, tab.label].join(" · "), icon: tab.icon, keywords: page.keywords, href: page.href,
    }));
    return [entry, ...below];
  })));
  return [...actions, ...pages, ...helpCommands()];
}

/** Every signed-in person may read the help and start the tour; neither is a permission. */
export function helpCommands(): Command[] {
  return [
    { id: "help:open", group: "Hilfe", label: "Hilfe öffnen", detail: "Erklärungen", icon: helpEntry.icon, keywords: helpEntry.keywords, href: helpEntry.href },
    { id: "help:tour", group: "Hilfe", label: "Rundgang starten", detail: "Willkommens-Rundgang", icon: Play, keywords: "willkommen einführung erklärung anleitung tour start einstieg neu", run: "tour" },
  ];
}

/** Lower case without umlaut trouble: "prüfung", "pruefung" and "prufung" all match. */
export function normalizeQuery(value: string) {
  return value
    .toLocaleLowerCase("de")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ß/g, "ss")
    .replace(/ae/g, "a")
    .replace(/oe/g, "o")
    .replace(/ue/g, "u")
    .trim();
}

function rank(command: Command, query: string, tokens: string[]) {
  const label = normalizeQuery(command.label);
  const everything = normalizeQuery(`${command.label} ${command.detail ?? ""} ${command.keywords ?? ""}`);
  if (!tokens.every((token) => everything.includes(token))) return null;
  if (label.startsWith(query)) return 0;
  if (label.split(/[\s:-]+/).some((word) => word.startsWith(query))) return 1;
  if (label.includes(query)) return 2;
  return 3;
}

const GROUPS: Command["group"][] = ["Aktionen", "Seiten", "Ansicht", "Hilfe"];

/** Every word must appear somewhere; better label matches come first, groups keep their order. */
export function searchCommands(commands: ReadonlyArray<Command>, input: string): Command[] {
  const query = normalizeQuery(input);
  if (!query) return GROUPS.flatMap((group) => commands.filter((command) => command.group === group));
  const tokens = query.split(/\s+/);
  const hits = commands.flatMap((command, index) => {
    const score = rank(command, query, tokens);
    return score === null ? [] : [{ command, score, index }];
  });
  /* The best group comes first; inside a group, the best match. */
  const best = (group: Command["group"]) => Math.min(...hits.filter((hit) => hit.command.group === group).map((hit) => hit.score), 9);
  const order = [...GROUPS].sort((a, b) => best(a) - best(b) || GROUPS.indexOf(a) - GROUPS.indexOf(b));
  return order.flatMap((group) => hits
    .filter((hit) => hit.command.group === group)
    .sort((a, b) => a.score - b.score || a.index - b.index)
    .map((hit) => hit.command));
}

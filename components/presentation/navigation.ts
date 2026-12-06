import {
  Banknote,
  BarChart3,
  Building2,
  CalendarClock,
  CircleHelp,
  FileText,
  HandCoins,
  History,
  Kanban,
  Landmark,
  LayoutDashboard,
  ListChecks,
  MessagesSquare,
  Package,
  Printer,
  ReceiptText,
  SearchCheck,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Tags,
  Target,
  Users,
  WalletCards,
  type LucideIcon,
} from "lucide-react";
import type { Permission } from "@/features/auth/permissions";
import type { WorkspaceKey } from "@/features/workspaces/registry";

/*
 * The one navigation config. A workspace has a handful of sections; a section with several
 * routes shows them as section tabs under the page title (kit `Page` renders them).
 * Sidebar, phone dock, "Mehr" sheet, section tabs and quick search all read this file.
 */

export type NavTab = {
  label: string;
  href: string;
  icon: LucideIcon;
  /* Who sees this entry; the page itself checks again on the server. */
  permission: Permission;
  /** Only there when the deployment has the feature switched on. */
  feature?: "reimbursements";
  /** Words people might type into quick search instead of the label. */
  keywords?: string;
  /** Pages below this tab that quick search can jump to; the page draws their own tabs. */
  pages?: ReadonlyArray<{ label: string; href: string; keywords?: string }>;
};

export type NavSection = {
  key: string;
  label: string;
  icon: LucideIcon;
  tabs: NavTab[];
};

export type WorkspaceNav = {
  /** Where the workspace starts. */
  home: string;
  sections: NavSection[];
};

/** Sections that sit in the phone dock; the rest live under "Mehr". */
export const DOCK_SIZE = 4;

export const workspaceNavigation: Record<WorkspaceKey, WorkspaceNav> = {
  finance: {
    home: "/dashboard",
    sections: [
      {
        key: "overview",
        label: "Übersicht",
        icon: LayoutDashboard,
        tabs: [{ label: "Übersicht", href: "/dashboard", icon: LayoutDashboard, permission: "viewTransparency", keywords: "start dashboard" }],
      },
      {
        key: "bookings",
        label: "Buchungen",
        icon: ReceiptText,
        tabs: [
          { label: "Transaktionen", href: "/dashboard/transactions", icon: ReceiptText, permission: "viewTransparency", keywords: "buchungen einnahmen ausgaben" },
          { label: "Erstattungen", href: "/dashboard/reimbursements", icon: Banknote, permission: "viewReimbursements", feature: "reimbursements", keywords: "auslagen antrag" },
        ],
      },
      {
        key: "receipts",
        label: "Belege",
        icon: FileText,
        tabs: [{ label: "Belege", href: "/dashboard/receipts", icon: FileText, permission: "viewReceipts", keywords: "quittung rechnung beleg upload" }],
      },
      {
        key: "funds",
        label: "Kassen",
        icon: WalletCards,
        tabs: [
          { label: "Kassen", href: "/dashboard/funds", icon: WalletCards, permission: "viewOperationalTransactions", keywords: "bargeld kassensturz bestand" },
          { label: "Bankverbindungen", href: "/dashboard/connections", icon: Landmark, permission: "manageWallets", keywords: "bank konto import iban" },
        ],
      },
      {
        key: "planning",
        label: "Planung",
        icon: Target,
        tabs: [
          { label: "Ziele", href: "/dashboard/goals", icon: Target, permission: "viewGoals", keywords: "sparziel finanzierung" },
          { label: "Beiträge", href: "/dashboard/contributions", icon: HandCoins, permission: "viewContributions", keywords: "zahlungen schüler offen" },
        ],
      },
      {
        key: "reports",
        label: "Berichte",
        icon: BarChart3,
        tabs: [
          { label: "Auswertung", href: "/dashboard/reports", icon: BarChart3, permission: "viewTransparency", keywords: "berichte diagramm statistik export csv" },
          { label: "Kassenbericht", href: "/dashboard/reports/kassenbericht", icon: Printer, permission: "exportData", keywords: "drucken pdf abschluss" },
        ],
      },
      {
        key: "closing",
        label: "Abschluss",
        icon: CalendarClock,
        tabs: [{ label: "Monatsabschluss", href: "/dashboard/periods", icon: CalendarClock, permission: "lockPeriods", keywords: "monat abschließen sperren periode zeitraum zeiträume" }],
      },
      {
        key: "audit",
        label: "Prüfung",
        icon: SearchCheck,
        tabs: [
          {
            label: "Prüfung",
            href: "/dashboard/audit",
            icon: SearchCheck,
            permission: "viewAuditArea",
            keywords: "kassenprüfung audit",
            pages: [
              { label: "Kassenprüfung in 5 Schritten", href: "/dashboard/audit/kassenpruefung", keywords: "zählen vergleichen unterschreiben" },
              { label: "Prüfung: Buchungen", href: "/dashboard/audit/transactions" },
              { label: "Prüfung: Belege", href: "/dashboard/audit/receipts" },
              { label: "Prüfung: Kassenzählungen", href: "/dashboard/audit/cash", keywords: "zählung abweichung" },
              { label: "Änderungsverlauf", href: "/dashboard/audit/log", keywords: "änderungen verlauf log prüfprotokoll" },
            ],
          },
        ],
      },
      {
        key: "administration",
        label: "Verwaltung",
        icon: SlidersHorizontal,
        tabs: [
          { label: "Personen", href: "/dashboard/people", icon: Users, permission: "viewMembers", keywords: "mitglieder klasse einladen" },
          { label: "Sperren und Verlauf", href: "/dashboard/admin", icon: ShieldCheck, permission: "manageMemberships", keywords: "admin zugänge zugang rollen sperren kassenprüfer verlauf protokoll" },
          { label: "Einstellungen", href: "/dashboard/settings", icon: Settings, permission: "viewSettings", keywords: "optionen allgemein" },
        ],
      },
    ],
  },
  sponsoring: {
    home: "/dashboard/w/sponsoring",
    sections: [
      {
        key: "overview",
        label: "Übersicht",
        icon: LayoutDashboard,
        tabs: [{ label: "Übersicht", href: "/dashboard/w/sponsoring", icon: LayoutDashboard, permission: "sponsoring:view", keywords: "start ziel" }],
      },
      {
        key: "companies",
        label: "Firmen",
        icon: Building2,
        tabs: [
          { label: "Liste", href: "/dashboard/w/sponsoring/companies", icon: Building2, permission: "sponsoring:view", keywords: "firmen sponsoren kontakte" },
          { label: "Pipeline", href: "/dashboard/w/sponsoring/pipeline", icon: Kanban, permission: "sponsoring:view", keywords: "status zusagen board" },
          { label: "Verlauf", href: "/dashboard/w/sponsoring/activity", icon: History, permission: "sponsoring:view", keywords: "aktivität notizen gespräche" },
        ],
      },
      {
        key: "tasks",
        label: "Aufgaben",
        icon: ListChecks,
        tabs: [{ label: "Aufgaben", href: "/dashboard/w/sponsoring/tasks", icon: ListChecks, permission: "sponsoring:view", keywords: "todo nächste schritte wiedervorlage" }],
      },
      {
        key: "offers",
        label: "Angebote",
        icon: Tags,
        tabs: [
          { label: "Pakete", href: "/dashboard/w/sponsoring/packages", icon: Package, permission: "sponsoring:view", keywords: "angebote preise leistungen" },
          { label: "Vorlagen", href: "/dashboard/w/sponsoring/templates", icon: MessagesSquare, permission: "sponsoring:view", keywords: "anschreiben mail dokumente" },
        ],
      },
      {
        key: "team",
        label: "Team",
        icon: Users,
        tabs: [{ label: "Team", href: "/dashboard/w/sponsoring/team", icon: Users, permission: "sponsoring:view", keywords: "mitglieder rollen" }],
      },
    ],
  },
};

/*
 * "Hilfe" is not a section and not a tab: every person may open it, it belongs to no workspace,
 * and it has its own place in the sidebar foot and in the "Mehr" sheet (next to the tour).
 * The page is /dashboard/help; quick search finds it as "Hilfe öffnen".
 */
export const helpEntry = {
  label: "Hilfe",
  href: "/dashboard/help",
  icon: CircleHelp,
  keywords: "hilfe fragen erklärung anleitung glossar wörter support",
} as const;

export function isHelpPath(pathname: string) {
  return pathname === helpEntry.href || pathname.startsWith(`${helpEntry.href}/`);
}

export type VisibleSection = NavSection & {
  /** The first tab the viewer may open; the section links there. */
  href: string;
};

export type NavViewer = {
  can: (permission: Permission) => boolean;
  showReimbursements: boolean;
};

/** Only what the viewer may open. A section without any such tab does not exist for them. */
export function visibleSections(workspace: WorkspaceKey, { can, showReimbursements }: NavViewer): VisibleSection[] {
  return workspaceNavigation[workspace].sections.flatMap((section) => {
    const tabs = section.tabs.filter((tab) => can(tab.permission) && (tab.feature !== "reimbursements" || showReimbursements));
    return tabs.length ? [{ ...section, tabs, href: tabs[0].href }] : [];
  });
}

function covers(href: string, pathname: string, home: string) {
  return pathname === href || (href !== home && pathname.startsWith(`${href}/`));
}

/** The section and tab a route belongs to. The longest matching tab wins; the home only matches itself. */
export function locate(sections: VisibleSection[], home: string, pathname: string) {
  let found: { section: VisibleSection; tab: NavTab } | undefined;
  for (const section of sections) {
    for (const tab of section.tabs) {
      if (covers(tab.href, pathname, home) && (!found || tab.href.length > found.tab.href.length)) found = { section, tab };
    }
  }
  return found;
}

/** aria-current for a link: "page" for the page itself, "location" for something above it. */
export function currentOf(href: string, pathname: string, active: boolean) {
  if (!active) return undefined;
  return pathname === href ? "page" : "location";
}

export function dockSections(sections: VisibleSection[]) {
  return { dock: sections.slice(0, DOCK_SIZE), more: sections.slice(DOCK_SIZE) };
}

/** Which workspace a route belongs to. Everything outside /dashboard/w/ is Finanzen. */
export function workspaceOfPath(pathname: string): WorkspaceKey {
  const match = /^\/dashboard\/w\/([a-z0-9-]+)/.exec(pathname);
  const key = match?.[1];
  return key && key in workspaceNavigation ? (key as WorkspaceKey) : "finance";
}

/** Deduplicate responsive variants while the router cache is fresh; later intent can retry. */
export function createNavigationPrefetcher(prefetch: (href: string) => void) {
  const requested = new Map<string, number>();
  return (href: string) => {
    const now = Date.now();
    const lastRequest = requested.get(href);
    if (lastRequest !== undefined && now - lastRequest < 30_000) return;
    requested.set(href, now);
    prefetch(href);
  };
}

import {
  BarChart3,
  Building2,
  CalendarClock,
  FileText,
  HandCoins,
  Banknote,
  Kanban,
  Landmark,
  LayoutDashboard,
  ListChecks,
  MessagesSquare,
  Package,
  ReceiptText,
  Settings,
  SearchCheck,
  ShieldCheck,
  Target,
  Users,
  WalletCards,
  type LucideIcon,
} from "lucide-react";
import type { Permission } from "@/features/auth/permissions";
import type { WorkspaceKey } from "@/features/workspaces/registry";

export type NavItem = {
  label: string;
  shortLabel?: string;
  href: string;
  icon: LucideIcon;
  group: "main" | "administration" | "settings";
  /* Who sees this entry; the page itself checks again on the server. */
  permission: Permission;
};

export type WorkspaceNav = {
  /** Where the workspace starts. */
  home: string;
  /** What the first group of the sidebar is called. */
  mainLabel: string;
  items: NavItem[];
  /* Routes that sit in the phone dock; everything else lives under "Mehr". */
  dock: string[];
};

export const workspaceNavigation: Record<WorkspaceKey, WorkspaceNav> = {
  finance: {
    home: "/dashboard",
    mainLabel: "Finanzen",
    items: [
      { label: "Übersicht", href: "/dashboard", icon: LayoutDashboard, group: "main", permission: "viewTransparency" },
      { label: "Transaktionen", shortLabel: "Buchungen", href: "/dashboard/transactions", icon: ReceiptText, group: "main", permission: "viewTransparency" },
      { label: "Belege", href: "/dashboard/receipts", icon: FileText, group: "main", permission: "viewReceipts" },
      { label: "Erstattungen", href: "/dashboard/reimbursements", icon: Banknote, group: "administration", permission: "viewReimbursements" },
      { label: "Kassen", shortLabel: "Kasse", href: "/dashboard/funds", icon: WalletCards, group: "main", permission: "viewOperationalTransactions" },
      { label: "Ziele", href: "/dashboard/goals", icon: Target, group: "administration", permission: "viewGoals" },
      { label: "Beiträge", href: "/dashboard/contributions", icon: HandCoins, group: "administration", permission: "viewContributions" },
      { label: "Berichte", href: "/dashboard/reports", icon: BarChart3, group: "administration", permission: "viewTransparency" },
      { label: "Personen", href: "/dashboard/people", icon: Users, group: "administration", permission: "viewMembers" },
      { label: "Zeiträume", href: "/dashboard/periods", icon: CalendarClock, group: "administration", permission: "lockPeriods" },
      { label: "Prüfung", href: "/dashboard/audit", icon: SearchCheck, group: "administration", permission: "viewAuditArea" },
      { label: "Bankverbindungen", href: "/dashboard/connections", icon: Landmark, group: "settings", permission: "manageWallets" },
      { label: "Admin", href: "/dashboard/admin", icon: ShieldCheck, group: "settings", permission: "manageMemberships" },
      { label: "Allgemein", href: "/dashboard/settings", icon: Settings, group: "settings", permission: "viewSettings" },
    ],
    dock: ["/dashboard", "/dashboard/transactions", "/dashboard/receipts", "/dashboard/funds"],
  },
  sponsoring: {
    home: "/dashboard/w/sponsoring",
    mainLabel: "Sponsoring",
    items: [
      { label: "Übersicht", href: "/dashboard/w/sponsoring", icon: LayoutDashboard, group: "main", permission: "sponsoring:view" },
      { label: "Firmen", href: "/dashboard/w/sponsoring/companies", icon: Building2, group: "main", permission: "sponsoring:view" },
      { label: "Verlauf", href: "/dashboard/w/sponsoring/activity", icon: MessagesSquare, group: "main", permission: "sponsoring:view" },
      { label: "Pipeline", href: "/dashboard/w/sponsoring/pipeline", icon: Kanban, group: "main", permission: "sponsoring:view" },
      { label: "Aufgaben", href: "/dashboard/w/sponsoring/tasks", icon: ListChecks, group: "main", permission: "sponsoring:view" },
      { label: "Pakete", href: "/dashboard/w/sponsoring/packages", icon: Package, group: "main", permission: "sponsoring:view" },
      { label: "Vorlagen", href: "/dashboard/w/sponsoring/templates", icon: FileText, group: "main", permission: "sponsoring:view" },
      { label: "Team", href: "/dashboard/w/sponsoring/team", icon: Users, group: "administration", permission: "sponsoring:view" },
    ],
    dock: ["/dashboard/w/sponsoring", "/dashboard/w/sponsoring/companies", "/dashboard/w/sponsoring/activity", "/dashboard/w/sponsoring/tasks"],
  },
};

/** Which workspace a route belongs to. Everything outside /dashboard/w/ is Finanzen. */
export function workspaceOfPath(pathname: string): WorkspaceKey {
  const match = /^\/dashboard\/w\/([a-z0-9-]+)/.exec(pathname);
  const key = match?.[1];
  return key && key in workspaceNavigation ? (key as WorkspaceKey) : "finance";
}

/** Group only the caller's visible links; never render empty landmarks or disclosures. */
export function navigationGroups(workspace: WorkspaceKey, items: NavItem[]) {
  const labels = {
    main: workspaceNavigation[workspace].mainLabel,
    administration: "Verwaltung",
    settings: "Einstellungen",
  };
  return (["main", "administration", "settings"] as const).flatMap((key) => {
    const links = items.filter((item) => item.group === key);
    return links.length ? [{ key, label: labels[key], links }] : [];
  });
}

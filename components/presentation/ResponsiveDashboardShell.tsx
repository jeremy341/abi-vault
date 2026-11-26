"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore, type ReactNode } from "react";
import {
  BarChart3,
  CalendarClock,
  FileText,
  Landmark,
  LayoutDashboard,
  MoreHorizontal,
  ReceiptText,
  Settings,
  ShieldCheck,
  Target,
  Users,
  WalletCards,
  type LucideIcon,
} from "lucide-react";
import { AbiMark } from "@/components/AbiMark";
import ThemeToggle from "@/components/ThemeToggle";
import { Sheet, SheetClose, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useAccess } from "@/components/auth/AccessProvider";
import type { Permission } from "@/features/auth/permissions";
import { usePresentationMode } from "@/hooks/use-presentation-mode";

/*
 * One responsive shell, no topbar:
 *   desktop → 240px sidebar
 *   tablet  → 80px icon rail
 *   phone   → five-item floating dock ("Mehr" opens a sheet)
 * The page scrolls; the navigation stays. Routes and permission checks are shared.
 */

const subscribeToHydration = () => () => {};
const getClientHydrationState = () => true;
const getServerHydrationState = () => false;

const ClerkUserButton = dynamic(
  () => import("@clerk/nextjs").then((module) => module.UserButton),
  { ssr: false },
);

type NavItem = {
  label: string;
  shortLabel?: string;
  href: string;
  icon: LucideIcon;
  group: "finance" | "administration";
  /* Who sees this entry; the page itself checks again on the server. */
  permission: Permission;
};

const navigationItems: NavItem[] = [
  { label: "Übersicht", href: "/dashboard", icon: LayoutDashboard, group: "finance", permission: "viewTransparency" },
  { label: "Transaktionen", shortLabel: "Buchungen", href: "/dashboard/transactions", icon: ReceiptText, group: "finance", permission: "viewTransparency" },
  { label: "Belege", href: "/dashboard/receipts", icon: FileText, group: "finance", permission: "viewReceipts" },
  { label: "Kassen", shortLabel: "Kasse", href: "/dashboard/funds", icon: WalletCards, group: "finance", permission: "viewOperationalTransactions" },
  { label: "Ziele", href: "/dashboard/goals", icon: Target, group: "finance", permission: "viewGoals" },
  { label: "Berichte", href: "/dashboard/reports", icon: BarChart3, group: "finance", permission: "viewTransparency" },
  { label: "Personen", href: "/dashboard/people", icon: Users, group: "administration", permission: "viewMembers" },
  { label: "Zeiträume", href: "/dashboard/periods", icon: CalendarClock, group: "administration", permission: "lockPeriods" },
  { label: "Bankverbindungen", href: "/dashboard/connections", icon: Landmark, group: "administration", permission: "manageWallets" },
  { label: "Admin", href: "/dashboard/admin", icon: ShieldCheck, group: "administration", permission: "manageMemberships" },
  { label: "Einstellungen", href: "/dashboard/settings", icon: Settings, group: "administration", permission: "viewSettings" },
];

/* Routes that sit in the phone dock; everything else lives under "Mehr". */
const dockHrefs = ["/dashboard", "/dashboard/transactions", "/dashboard/receipts", "/dashboard/funds"];

function NavLinks({ items, pathname, label, compact }: { items: NavItem[]; pathname: string; label: string; compact: boolean }) {
  return (
    <nav className="shell-nav" aria-label={label}>
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            className="shell-link"
            aria-current={pathname === item.href ? "page" : undefined}
            aria-label={compact ? item.label : undefined}
            title={compact ? item.label : undefined}
          >
            <Icon aria-hidden="true" />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function AccountFoot() {
  return (
    <div className="shell-foot">
      <div className="shell-account">
        <ClerkUserButton />
        <span>Konto</span>
      </div>
      <ThemeToggle />
    </div>
  );
}

function SideNavigation({ pathname, items, compact }: { pathname: string; items: NavItem[]; compact: boolean }) {
  return (
    <aside className="shell-side">
      <Link href="/dashboard" className="shell-brand" aria-label="Abi Vault, zur Übersicht">
        <AbiMark className="shell-mark" />
        <span className="shell-brand-text">
          <b>Abi Vault</b>
          <span>Abi 2026</span>
        </span>
      </Link>
      <NavLinks label="Finanzen" compact={compact} pathname={pathname} items={items.filter((item) => item.group === "finance")} />
      <NavLinks label="Verwaltung" compact={compact} pathname={pathname} items={items.filter((item) => item.group === "administration")} />
      <AccountFoot />
    </aside>
  );
}

function PhoneNavigation({ pathname, items }: { pathname: string; items: NavItem[] }) {
  const dockItems = dockHrefs
    .map((href) => items.find((item) => item.href === href))
    .filter((item): item is NavItem => Boolean(item));
  const sheetItems = items.filter((item) => !dockHrefs.includes(item.href));
  const sheetActive = sheetItems.some((item) => item.href === pathname);

  return (
    <nav className="shell-dock" aria-label="Hauptnavigation">
      {dockItems.map((item) => {
        const Icon = item.icon;
        const active = pathname === item.href;
        return (
          <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined} className="shell-dock-item" data-active={active || undefined}>
            <Icon aria-hidden="true" />
            <span>{item.shortLabel ?? item.label}</span>
          </Link>
        );
      })}

      <Sheet>
        <SheetTrigger className="shell-dock-item" data-active={sheetActive || undefined}>
          <MoreHorizontal aria-hidden="true" />
          <span>Mehr</span>
        </SheetTrigger>
        <SheetContent side="bottom" className="shell-sheet" dragDismiss showCloseButton={false}>
          <SheetHeader className="px-3 pt-0">
            <SheetTitle>Abi Vault · Abi 2026</SheetTitle>
          </SheetHeader>
          <div className="shell-nav">
            {sheetItems.map((item) => {
              const Icon = item.icon;
              return (
                <SheetClose
                  key={item.href}
                  nativeButton={false}
                  render={<Link href={item.href} aria-current={pathname === item.href ? "page" : undefined} className="shell-link" />}
                >
                  <Icon aria-hidden="true" />
                  <span>{item.label}</span>
                </SheetClose>
              );
            })}
          </div>
          <AccountFoot />
        </SheetContent>
      </Sheet>
    </nav>
  );
}

export default function ResponsiveDashboardShell({ children }: { children: ReactNode }) {
  const { can } = useAccess();
  const mode = usePresentationMode();
  const pathname = usePathname();
  const shellReady = useSyncExternalStore(subscribeToHydration, getClientHydrationState, getServerHydrationState);

  /* The server can't know the viewport, so it renders an empty frame. */
  if (!shellReady) return <div className="shell" aria-busy="true" />;

  const visibleItems = navigationItems.filter((item) => can(item.permission));

  return (
    <div className="shell" data-presentation={mode}>
      <a className="shell-skip" href="#dashboard-content">
        Zum Inhalt springen
      </a>
      {mode === "phone" ? null : <SideNavigation pathname={pathname} items={visibleItems} compact={mode === "tablet"} />}
      <main id="dashboard-content" className="shell-main" tabIndex={-1}>
        {children}
      </main>
      {mode === "phone" ? <PhoneNavigation pathname={pathname} items={visibleItems} /> : null}
    </div>
  );
}

"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import {
  BarChart3,
  Bell,
  CalendarClock,
  CalendarDays,
  ChevronDown,
  FileText,
  Landmark,
  LayoutDashboard,
  MoreHorizontal,
  ReceiptText,
  Search,
  Settings,
  Target,
  Users,
  WalletCards,
  X,
  type LucideIcon,
} from "lucide-react";
import AbiLogo from "@/components/AbiLogo";
import ThemeToggle from "@/components/ThemeToggle";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { usePresentationMode, type PresentationMode } from "@/hooks/use-presentation-mode";
import { useAuth } from "@clerk/nextjs";
import styles from "./presentation.module.css";

/*
 * One responsive shell. The mode from usePresentationMode picks the chrome:
 *   desktop → inset 256px workspace rail + utility bar
 *   tablet  → 72px icon rail + utility bar
 *   phone   → topbar + five-item bottom dock ("Mehr" opens a sheet)
 * Navigation data, routes and permission checks are shared across all three.
 */

const subscribeToHydration = () => () => {};
const getClientHydrationState = () => true;
const getServerHydrationState = () => false;

const ClerkUserButton = dynamic(
  () => import("@clerk/nextjs").then((module) => module.UserButton),
  { ssr: false },
);

type NavAccess = "admin" | "banking";

type NavItem = {
  label: string;
  shortLabel: string;
  href: string;
  icon: LucideIcon;
  group: "finance" | "administration";
  access?: NavAccess;
};

const navigationItems: NavItem[] = [
  { label: "Übersicht", shortLabel: "Übersicht", href: "/dashboard", icon: LayoutDashboard, group: "finance" },
  { label: "Transaktionen", shortLabel: "Transaktionen", href: "/dashboard/transactions", icon: ReceiptText, group: "finance" },
  { label: "Belege", shortLabel: "Belege", href: "/dashboard/receipts", icon: FileText, group: "finance" },
  { label: "Ziele", shortLabel: "Ziele", href: "/dashboard/goals", icon: Target, group: "finance" },
  { label: "Kassen", shortLabel: "Kasse", href: "/dashboard/funds", icon: WalletCards, group: "finance" },
  { label: "Berichte", shortLabel: "Berichte", href: "/dashboard/reports", icon: BarChart3, group: "finance" },
  { label: "Personen", shortLabel: "Personen", href: "/dashboard/people", icon: Users, group: "administration" },
  { label: "Einstellungen", shortLabel: "Einstellungen", href: "/dashboard/settings", icon: Settings, group: "administration" },
  { label: "Zeiträume", shortLabel: "Zeiträume", href: "/dashboard/periods", icon: CalendarClock, group: "administration", access: "admin" },
  { label: "Bankverbindungen", shortLabel: "Banken", href: "/dashboard/connections", icon: Landmark, group: "administration", access: "banking" },
];

/* Routes that sit in the phone dock; everything else lives under "Mehr". */
const dockHrefs = ["/dashboard", "/dashboard/transactions", "/dashboard/receipts", "/dashboard/funds"];

const pageInformation: Record<string, { title: string; description: string }> = {
  "/dashboard": {
    title: "Finanzübersicht",
    description: "Klassenfinanzen auf einen Blick.",
  },
  "/dashboard/transactions": {
    title: "Transaktionen",
    description: "Alle Einnahmen und Ausgaben im Überblick.",
  },
  "/dashboard/receipts": {
    title: "Belege",
    description: "Belege hochladen, prüfen und zuordnen.",
  },
  "/dashboard/goals": {
    title: "Ziele",
    description: "Sparziele planen und Fortschritte verfolgen.",
  },
  "/dashboard/funds": {
    title: "Kassen",
    description: "Barkasse und Kassenbestand verwalten.",
  },
  "/dashboard/reports": {
    title: "Berichte",
    description: "Finanzdaten transparent auswerten.",
  },
  "/dashboard/people": {
    title: "Personen",
    description: "Mitglieder und Rollen verwalten.",
  },
  "/dashboard/settings": {
    title: "Einstellungen",
    description: "Arbeitsbereich und Zugriffe konfigurieren.",
  },
  "/dashboard/periods": {
    title: "Zeiträume",
    description: "Buchungszeiträume öffnen und sicher abschließen.",
  },
  "/dashboard/connections": {
    title: "Bankverbindungen",
    description: "Verbundene Bankkonten verwalten.",
  },
};

type OpenMenu = "notifications" | null;

function pageFor(pathname: string) {
  return pageInformation[pathname] ?? pageInformation["/dashboard"];
}

function stopPointer(event: ReactPointerEvent) {
  event.stopPropagation();
}

/* Navigation ------------------------------------------------------------ */

function NavLink({ item, active, compact }: { item: NavItem; active: boolean; compact: boolean }) {
  const Icon = item.icon;
  const className = compact
    ? `${styles.railLink} ${active ? styles.railLinkActive : ""}`
    : `${styles.navLink} ${active ? styles.navLinkActive : ""}`;
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      aria-label={compact ? item.label : undefined}
      title={compact ? item.label : undefined}
      className={className}
    >
      <Icon aria-hidden="true" />
      {compact ? null : <span>{item.label}</span>}
    </Link>
  );
}

function SideNavigation({
  mode,
  pathname,
  items,
}: {
  mode: "desktop" | "tablet";
  pathname: string;
  items: NavItem[];
}) {
  const compact = mode === "tablet";
  const [workspaceOpen, setWorkspaceOpen] = useState(false);
  const finance = items.filter((item) => item.group === "finance");
  const administration = items.filter((item) => item.group === "administration");

  useEffect(() => {
    if (!workspaceOpen) return;

    function closeOnPointerDown() {
      setWorkspaceOpen(false);
    }

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setWorkspaceOpen(false);
    }

    document.addEventListener("pointerdown", closeOnPointerDown);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnPointerDown);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [workspaceOpen]);

  return (
    <aside className={`${styles.sidebar} ${compact ? styles.rail : ""}`} aria-label="Hauptnavigation">
      <div className={styles.brand}>
        <AbiLogo compact={compact} />
      </div>
      <CohortControl
        open={workspaceOpen}
        onToggle={() => setWorkspaceOpen((open) => !open)}
        onClose={() => setWorkspaceOpen(false)}
        compact={compact}
      />
      <NavigationSearch items={items} compact={compact} />
      {compact ? (
        <nav className={styles.railNavigation}>
          {items.map((item) => (
            <NavLink key={item.href} item={item} active={pathname === item.href} compact />
          ))}
        </nav>
      ) : (
        <nav className={styles.navigation}>
          <section className={styles.navGroup}>
            <h2>Finanzen</h2>
            {finance.map((item) => (
              <NavLink key={item.href} item={item} active={pathname === item.href} compact={false} />
            ))}
          </section>
          <section className={styles.navGroup}>
            <h2>Verwaltung</h2>
            {administration.map((item) => (
              <NavLink key={item.href} item={item} active={pathname === item.href} compact={false} />
            ))}
          </section>
        </nav>
      )}
      <div className={styles.sidebarFooter}>
        <div className={styles.accountArea}>
          <div className={styles.accountProfile}>
            <ClerkUserButton />
            {compact ? null : <span>Konto</span>}
          </div>
          <ThemeToggle />
        </div>
      </div>
    </aside>
  );
}

function PhoneNavigation({
  pathname,
  items,
}: {
  pathname: string;
  items: NavItem[];
}) {
  const dockItems = dockHrefs
    .map((href) => items.find((item) => item.href === href))
    .filter((item): item is NavItem => Boolean(item));
  const sheetItems = items.filter((item) => !dockHrefs.includes(item.href));
  const sheetActive = sheetItems.some((item) => item.href === pathname);

  return (
    <nav className={styles.dock} aria-label="Hauptnavigation">
      {dockItems.map((item) => {
        const Icon = item.icon;
        const active = pathname === item.href;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`${styles.dockItem} ${active ? styles.dockItemActive : ""}`}
          >
            <Icon aria-hidden="true" />
            <span>{item.shortLabel}</span>
          </Link>
        );
      })}

      <Sheet>
        <SheetTrigger className={`${styles.dockItem} ${sheetActive ? styles.dockItemActive : ""}`}>
          <MoreHorizontal aria-hidden="true" />
          <span>Mehr</span>
        </SheetTrigger>
        <SheetContent side="bottom" className={styles.sheet} dragDismiss dragHandleClassName={styles.sheetHandle}>
          <SheetHeader>
            <SheetTitle>Weitere Bereiche</SheetTitle>
            <SheetDescription>Ziele, Auswertungen und Verwaltung öffnen.</SheetDescription>
          </SheetHeader>
          <div className={styles.sheetGrid}>
            {sheetItems.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <SheetClose
                  key={item.href}
                  nativeButton={false}
                  render={
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={`${styles.sheetLink} ${active ? styles.sheetLinkActive : ""}`}
                    />
                  }
                >
                  <Icon aria-hidden="true" />
                  <span>{item.label}</span>
                </SheetClose>
              );
            })}
          </div>
          <SheetFooter className={styles.sheetFooter}>
            <ThemeToggle />
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </nav>
  );
}

/* Topbar ---------------------------------------------------------------- */

function NotificationControl({
  mode,
  open,
  onToggle,
}: {
  mode: PresentationMode;
  open: boolean;
  onToggle: () => void;
}) {
  if (mode === "phone") {
    return (
      <Sheet>
        <SheetTrigger className={styles.iconButton} aria-label="Benachrichtigungen">
          <Bell aria-hidden="true" />
        </SheetTrigger>
        <SheetContent side="bottom" className={styles.sheet} dragDismiss dragHandleClassName={styles.sheetHandle}>
          <SheetHeader>
            <SheetTitle>Benachrichtigungen</SheetTitle>
            <SheetDescription>Keine neuen Hinweise.</SheetDescription>
          </SheetHeader>
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <div className={styles.actionControl} onPointerDown={stopPointer}>
      <button
        type="button"
        className={styles.iconButton}
        aria-label="Benachrichtigungen"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={onToggle}
      >
        <Bell aria-hidden="true" />
      </button>
      {open ? (
        <div className={styles.popover} role="dialog" aria-label="Benachrichtigungen">
          <strong>Benachrichtigungen</strong>
          <p>Keine neuen Hinweise.</p>
        </div>
      ) : null}
    </div>
  );
}

function CohortControl({
  open,
  onToggle,
  onClose,
  compact = false,
}: {
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  compact?: boolean;
}) {
  return (
    <div className={styles.actionControl} onPointerDown={stopPointer}>
      <button
        type="button"
        className={compact ? styles.workspaceButtonCompact : styles.workspaceButton}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={compact ? "Arbeitsbereich Abi 2026 auswählen" : undefined}
        onClick={onToggle}
      >
        <CalendarDays aria-hidden="true" />
        {compact ? null : (
          <span>
            <strong>Abi 2026</strong>
            <small>Arbeitsbereich</small>
          </span>
        )}
        {compact ? null : <ChevronDown aria-hidden="true" />}
      </button>
      {open ? (
        <div className={styles.popover} role="menu" aria-label="Jahrgang auswählen">
          <button type="button" role="menuitem" className={styles.menuItem} onClick={onClose}>
            <CalendarDays aria-hidden="true" />
            <span>
              <strong>Abi 2026</strong>
              <small>Aktiver Jahrgang</small>
            </span>
          </button>
          <Link href="/dashboard/settings" role="menuitem" className={styles.menuItem} onClick={onClose}>
            <Settings aria-hidden="true" />
            <span>Jahrgang verwalten</span>
          </Link>
        </div>
      ) : null}
    </div>
  );
}

function NavigationSearch({ items, compact }: { items: NavItem[]; compact: boolean }) {
  const [query, setQuery] = useState("");
  const normalizedQuery = query.trim().toLocaleLowerCase("de-DE");
  const matches = items.filter((item) =>
    !normalizedQuery || `${item.label} ${item.group}`.toLocaleLowerCase("de-DE").includes(normalizedQuery),
  );

  return (
    <Sheet>
      <SheetTrigger
        className={`${styles.searchTrigger} ${compact ? styles.searchTriggerCompact : ""}`}
        aria-label={compact ? "Bereiche durchsuchen" : undefined}
      >
        <Search aria-hidden="true" />
        {compact ? null : <span>Suchen</span>}
      </SheetTrigger>
      <SheetContent side="top" className={styles.searchSheet} showCloseButton={false}>
        <SheetHeader className={styles.searchHeader}>
          <SheetTitle>Bereiche durchsuchen</SheetTitle>
          <SheetDescription>Finde einen Bereich in Abi Vault.</SheetDescription>
        </SheetHeader>
        <SheetClose className={styles.searchClose} aria-label="Suche schließen">
          <X aria-hidden="true" />
        </SheetClose>
        <label className={styles.searchField}>
          <Search aria-hidden="true" />
          <input
            autoFocus
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Bereich suchen"
            aria-label="Bereich suchen"
          />
        </label>
        <nav className={styles.searchResults} aria-label="Suchergebnisse">
          {matches.length ? matches.map((item) => {
            const Icon = item.icon;
            return (
              <SheetClose
                key={item.href}
                nativeButton={false}
                render={<Link href={item.href} className={styles.searchResult} />}
              >
                <Icon aria-hidden="true" />
                <span>{item.label}</span>
                <small>{item.group === "finance" ? "Finanzen" : "Verwaltung"}</small>
              </SheetClose>
            );
          }) : <p className={styles.searchEmpty}>Keine passenden Bereiche gefunden.</p>}
        </nav>
      </SheetContent>
    </Sheet>
  );
}

function Topbar({ mode, pathname }: { mode: PresentationMode; pathname: string }) {
  const page = pageFor(pathname);
  const [openMenu, setOpenMenu] = useState<OpenMenu>(null);

  useEffect(() => {
    if (!openMenu) return;

    function closeMenu(event: KeyboardEvent | PointerEvent) {
      if (event instanceof KeyboardEvent && event.key !== "Escape") return;
      setOpenMenu(null);
    }

    document.addEventListener("keydown", closeMenu);
    document.addEventListener("pointerdown", closeMenu);
    return () => {
      document.removeEventListener("keydown", closeMenu);
      document.removeEventListener("pointerdown", closeMenu);
    };
  }, [openMenu]);

  const toggle = (menu: Exclude<OpenMenu, null>) => () =>
    setOpenMenu((current) => (current === menu ? null : menu));

  return (
    <header className={`${styles.topbar} ${pathname === "/dashboard" ? styles.topbarUtility : ""}`}>
      {mode === "phone" ? (
        <p className={styles.phoneTopbarTitle} aria-hidden="true">
          {page.title}
        </p>
      ) : pathname === "/dashboard" ? null : (
        <div className={styles.title}>
          <h1>{page.title}</h1>
          {mode === "desktop" ? <p>{page.description}</p> : null}
        </div>
      )}
      <div className={styles.actions}>
        <NotificationControl mode={mode} open={openMenu === "notifications"} onToggle={toggle("notifications")} />
        {mode === "phone" ? <ClerkUserButton /> : null}
      </div>
    </header>
  );
}

function PhoneHeading({ pathname }: { pathname: string }) {
  const page = pageFor(pathname);
  return (
    <div className={styles.phoneHeading}>
      <h1>{page.title}</h1>
      <p>{page.description}</p>
    </div>
  );
}

/* Shell ----------------------------------------------------------------- */

function ShellFallback() {
  return (
    <div className={`${styles.shell} ${styles.desktop} ${styles.fallback}`} aria-hidden="true">
      <div className={styles.fallbackSidebar}>
        <span className={styles.fallbackLogo} />
        <span />
        <span />
        <span />
        <span />
        <span />
      </div>
      <div className={styles.workspace}>
        <div className={styles.fallbackTopbar}>
          <span />
          <span />
        </div>
        <div className={styles.fallbackContent}>
          <span />
          <span />
          <span />
        </div>
      </div>
      <div className={styles.fallbackDock}>
        <span />
        <span />
        <span />
        <span />
        <span />
      </div>
    </div>
  );
}

export default function ResponsiveDashboardShell({
  children,
}: {
  children: ReactNode;
}) {
  const mode = usePresentationMode();
  const pathname = usePathname();
  const { orgRole } = useAuth();
  const isLocal = process.env.NEXT_PUBLIC_ABI_VAULT_LOCAL_MODE === "true";
  const isAdmin = isLocal || orgRole === "org:admin";
  const canManageBanking = isAdmin || orgRole === "org:supervisor";
  const shellReady = useSyncExternalStore(
    subscribeToHydration,
    getClientHydrationState,
    getServerHydrationState,
  );

  if (!shellReady) return <ShellFallback />;

  const visibleItems = navigationItems.filter((item) => {
    if (item.access === "admin") return isAdmin;
    if (item.access === "banking") return canManageBanking;
    return true;
  });

  const modeClass = mode === "desktop" ? styles.desktop : mode === "tablet" ? styles.tablet : styles.phone;

  return (
    <div className={`${styles.shell} ${modeClass}`} data-presentation={mode}>
      <a className={styles.skipLink} href="#dashboard-content">
        Zum Inhalt springen
      </a>
      {mode === "phone" ? null : <SideNavigation mode={mode} pathname={pathname} items={visibleItems} />}
      <div className={styles.workspace}>
        <Topbar mode={mode} pathname={pathname} />
        <main id="dashboard-content" className={styles.content}>
          {mode === "phone" && pathname !== "/dashboard" ? <PhoneHeading pathname={pathname} /> : null}
          {children}
        </main>
      </div>
      {mode === "phone" ? <PhoneNavigation pathname={pathname} items={visibleItems} /> : null}
    </div>
  );
}

"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore, type ReactNode } from "react";
import { Check, ChevronsUpDown, MoreHorizontal } from "lucide-react";
import { AbiMark } from "@/components/AbiMark";
import ThemeToggle from "@/components/ThemeToggle";
import { Sheet, SheetClose, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useAccess } from "@/components/auth/AccessProvider";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { workspaceNavigation, workspaceOfPath, type NavItem } from "@/components/presentation/navigation";
import { WORKSPACE_NAMES, type WorkspaceAccess, type WorkspaceKey } from "@/features/workspaces/registry";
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

type Switch = { active: WorkspaceKey; workspaces: WorkspaceAccess[] };

/* The brand block. With more than one workspace it opens the list of them. */
function Brand({ active, workspaces }: Switch) {
  const name = WORKSPACE_NAMES[active];
  const content = (
    <>
      <AbiMark className="shell-mark" />
      <span className="shell-brand-text">
        <b>Abi Vault</b>
        <span>{workspaces.length > 1 ? name : "Abi 2026"}</span>
      </span>
    </>
  );
  if (workspaces.length < 2) {
    return <Link href={workspaceNavigation[active].home} className="shell-brand" aria-label="Abi Vault, zur Übersicht">{content}</Link>;
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="shell-brand shell-switch" aria-label={`Bereich wechseln. Jetzt: ${name}`}>
        {content}
        <ChevronsUpDown className="shell-switch-icon" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="shell-switch-menu">
        {workspaces.map((workspace) => (
          <DropdownMenuItem key={workspace.key} render={<Link href={workspaceNavigation[workspace.key].home} />}>
            <span>{workspace.name}</span>
            {workspace.key === active ? <Check aria-hidden="true" /> : null}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function SideNavigation({ pathname, items, compact, ...switcher }: { pathname: string; items: NavItem[]; compact: boolean } & Switch) {
  return (
    <aside className="shell-side">
      <Brand {...switcher} />
      <NavLinks label={workspaceNavigation[switcher.active].mainLabel} compact={compact} pathname={pathname} items={items.filter((item) => item.group === "main")} />
      <NavLinks label="Verwaltung" compact={compact} pathname={pathname} items={items.filter((item) => item.group === "administration")} />
      <AccountFoot />
    </aside>
  );
}

function PhoneNavigation({ pathname, items, active, workspaces }: { pathname: string; items: NavItem[] } & Switch) {
  const dockHrefs = workspaceNavigation[active].dock;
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
            <SheetTitle>Abi Vault · {workspaces.length > 1 ? WORKSPACE_NAMES[active] : "Abi 2026"}</SheetTitle>
          </SheetHeader>
          {workspaces.length > 1 ? (
            <div className="shell-nav" role="group" aria-label="Bereich wechseln">
              {workspaces.filter((workspace) => workspace.key !== active).map((workspace) => (
                <SheetClose key={workspace.key} nativeButton={false} render={<Link href={workspaceNavigation[workspace.key].home} className="shell-link" />}>
                  <ChevronsUpDown aria-hidden="true" />
                  <span>Zu {workspace.name} wechseln</span>
                </SheetClose>
              ))}
            </div>
          ) : null}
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
  const { can, workspaces } = useAccess();
  const mode = usePresentationMode();
  const pathname = usePathname();
  const shellReady = useSyncExternalStore(subscribeToHydration, getClientHydrationState, getServerHydrationState);

  /* The server can't know the viewport, so it renders an empty frame. */
  if (!shellReady) return <div className="shell" aria-busy="true" />;

  const active = workspaceOfPath(pathname);
  const visibleItems = workspaceNavigation[active].items.filter((item) => can(item.permission));

  return (
    <div className="shell" data-presentation={mode}>
      <a className="shell-skip" href="#dashboard-content">
        Zum Inhalt springen
      </a>
      {mode === "phone" ? null : <SideNavigation pathname={pathname} items={visibleItems} compact={mode === "tablet"} active={active} workspaces={workspaces} />}
      <main id="dashboard-content" className="shell-main" tabIndex={-1}>
        {children}
      </main>
      {mode === "phone" ? <PhoneNavigation pathname={pathname} items={visibleItems} active={active} workspaces={workspaces} /> : null}
    </div>
  );
}

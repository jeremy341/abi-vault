"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Check, ChevronDown, ChevronRight, ChevronsUpDown, MoreHorizontal, Settings, ShieldCheck } from "lucide-react";
import AccountMenu from "@/components/account/AccountMenu";
import { useProfileHandoff } from "@/components/account/use-profile-handoff";
import { AbiMark } from "@/components/AbiMark";
import ThemeToggle from "@/components/ThemeToggle";
import { Sheet, SheetClose, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useAccess } from "@/components/auth/AccessProvider";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { createNavigationPrefetcher, navigationGroups, workspaceNavigation, workspaceOfPath, type NavItem } from "@/components/presentation/navigation";
import { WORKSPACE_NAMES, type WorkspaceAccess, type WorkspaceKey } from "@/features/workspaces/registry";
import { usePresentationMode } from "@/hooks/use-presentation-mode";

/*
 * One responsive shell, no topbar:
 *   desktop → 240px sidebar
 *   tablet  → compact 80px navigation rail
 *   phone   → permission-aware tab bar ("Mehr" opens a sheet)
 * The page scrolls; the navigation stays. Routes and permission checks are shared.
 */

function NavLinks({ items, pathname, currentHref, label, compact, prefetchRoute }: { items: NavItem[]; pathname: string; currentHref?: string; label: string; compact: boolean; prefetchRoute: (href: string) => void }) {
  return (
    <nav className="shell-nav" aria-label={label}>
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            prefetch={false}
            onMouseEnter={() => prefetchRoute(item.href)}
            onFocus={() => prefetchRoute(item.href)}
            className="shell-link"
            aria-current={currentHref === item.href ? (pathname === item.href ? "page" : "location") : undefined}
            aria-label={compact ? item.label : undefined}
            title={compact ? item.label : undefined}
          >
            <Icon aria-hidden="true" />
            <span aria-hidden={compact || undefined}>{compact ? item.compactLabel ?? item.label : item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function AccountFoot({ placement, closeSheetForProfile }: { placement: "sidebar" | "sheet"; closeSheetForProfile?: (openProfile: () => void) => void }) {
  return (
    <div className="shell-foot">
      <AccountMenu placement={placement} closeSheetForProfile={closeSheetForProfile} />
      <ThemeToggle />
    </div>
  );
}

type Switch = { active: WorkspaceKey; workspaces: WorkspaceAccess[] };

/* The brand block. With more than one workspace it opens the list of them. */
function Brand({ active, workspaces, prefetchRoute }: Switch & { prefetchRoute: (href: string) => void }) {
  const name = WORKSPACE_NAMES[active];
  const switchLabel = `Bereich wechseln. Jetzt: ${name}`;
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
    return <Link href={workspaceNavigation[active].home} prefetch={false} onMouseEnter={() => prefetchRoute(workspaceNavigation[active].home)} onFocus={() => prefetchRoute(workspaceNavigation[active].home)} className="shell-brand" aria-label="Abi Vault, zur Übersicht">{content}</Link>;
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="shell-brand shell-switch" aria-label={switchLabel} title={switchLabel}>
        {content}
        <ChevronsUpDown className="shell-switch-icon" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="shell-switch-menu" aria-label="Bereich wechseln">
        {workspaces.map((workspace) => (
          <DropdownMenuItem key={workspace.key} render={<Link href={workspaceNavigation[workspace.key].home} prefetch={false} onMouseEnter={() => prefetchRoute(workspaceNavigation[workspace.key].home)} onFocus={() => prefetchRoute(workspaceNavigation[workspace.key].home)} aria-current={workspace.key === active ? "true" : undefined} />}>
            <span>{workspace.name}</span>
            {workspace.key === active ? <Check aria-hidden="true" /> : null}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Native disclosure keeps pointer, keyboard and screen-reader behavior in sync.
 * Save manual choices only: following a deep link must not change the default. */
function SidebarDisclosure({ group, label, active, pathname, children, compact }: {
  group: NavItem["group"]; label: string; active: boolean; pathname: string; children: ReactNode; compact: boolean;
}) {
  const details = useRef<HTMLDetailsElement>(null);
  const preference = useRef(false);
  const key = `abi-vault:sidebar:finance:${group}`;
  const GroupIcon = group === "administration" ? ShieldCheck : Settings;
  const compactLabel = group === "administration" ? "Verw." : "Einst.";
  useEffect(() => {
    try {
      preference.current = localStorage.getItem(key) === "open";
    } catch { /* Storage is optional in private or restricted browsers. */ }
    if (details.current) details.current.open = active || preference.current;
  }, [active, pathname, key]);

  function rememberToggle() {
    if (!details.current) return;
    // The summary's default click action (including keyboard activation) toggles next.
    preference.current = !details.current.open;
    try {
      localStorage.setItem(key, preference.current ? "open" : "closed");
    } catch { /* The native control still works without persistent storage. */ }
  }

  return (
    <details className="shell-disclosure" ref={details} open={active}>
      <summary aria-label={compact ? label : undefined} title={label} onClick={rememberToggle}>
        {compact ? <GroupIcon className="shell-disclosure-icon" aria-hidden="true" /> : null}
        <span className="shell-disclosure-label">{compact ? compactLabel : label}</span>
        <ChevronRight className="shell-disclosure-chevron" aria-hidden="true" />
      </summary>
      {children}
    </details>
  );
}

function SideNavigation({ pathname, currentHref, items, compact, prefetchRoute, ...switcher }: { pathname: string; currentHref?: string; items: NavItem[]; compact: boolean; prefetchRoute: (href: string) => void } & Switch) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [hasMoreBelow, setHasMoreBelow] = useState(false);

  useEffect(() => {
    const scrollRegion = scrollRef.current;
    if (!scrollRegion) return;

    const updateScrollCue = () => {
      setHasMoreBelow(scrollRegion.scrollTop + scrollRegion.clientHeight < scrollRegion.scrollHeight - 1);
    };
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(updateScrollCue);
    observer?.observe(scrollRegion);
    Array.from(scrollRegion.children).forEach((child) => observer?.observe(child));
    scrollRegion.addEventListener("scroll", updateScrollCue, { passive: true });
    window.addEventListener("resize", updateScrollCue);
    updateScrollCue();

    return () => {
      observer?.disconnect();
      scrollRegion.removeEventListener("scroll", updateScrollCue);
      window.removeEventListener("resize", updateScrollCue);
    };
  }, [items, compact]);

  return (
    <aside className="shell-side">
      <Brand {...switcher} prefetchRoute={prefetchRoute} />
      <div className="shell-side-nav-region">
        <div className="shell-side-scroll" ref={scrollRef}>
          {navigationGroups(switcher.active, items).map(({ key, label, links }) => {
            const nav = <NavLinks key={key} label={label} compact={compact} pathname={pathname} currentHref={currentHref} items={links} prefetchRoute={prefetchRoute} />;
            if (key === "main" || switcher.active !== "finance") return nav;
            return (
              <SidebarDisclosure key={key} group={key} label={label} compact={compact} pathname={pathname} active={links.some(item => item.href === currentHref)}>
                {nav}
              </SidebarDisclosure>
            );
          })}
        </div>
        {compact && hasMoreBelow ? <span className="shell-scroll-cue" aria-hidden="true"><ChevronDown /></span> : null}
      </div>
      <AccountFoot placement="sidebar" />
    </aside>
  );
}

/** Safari overlays the soft keyboard on the layout viewport. Don't cover the
 * form with a fixed tab bar while that keyboard is open. Browser chrome,
 * hardware-keyboard focus and pinch zoom alone must not hide navigation. */
function usePhoneDockRef() {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const viewport = window.visualViewport;
    const dock = ref.current;
    if (!viewport || !dock) return;
    let frame = 0;
    const update = () => {
      const field = document.activeElement;
      const editing = field instanceof HTMLElement && (
        field.isContentEditable || field.matches('textarea, input:not([type]), input:is([type=text],[type=search],[type=email],[type=url],[type=tel],[type=number],[type=password])')
      );
      const keyboard = editing && Math.abs(viewport.scale - 1) < 0.01 && window.innerHeight - viewport.height > 120;
      dock.toggleAttribute("data-keyboard", keyboard);
    };
    function queue() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    }
    viewport.addEventListener("resize", queue);
    document.addEventListener("focusin", queue);
    document.addEventListener("focusout", queue);
    queue();
    return () => {
      cancelAnimationFrame(frame);
      viewport.removeEventListener("resize", queue);
      document.removeEventListener("focusin", queue);
      document.removeEventListener("focusout", queue);
    };
  }, []);
  return ref;
}

function PhoneNavigation({ pathname, currentHref, items, active, workspaces, prefetchRoute }: { pathname: string; currentHref?: string; items: NavItem[]; prefetchRoute: (href: string) => void } & Switch) {
  const dockRef = usePhoneDockRef();
  const [open, setOpen] = useState(false);
  const leavingForPage = useRef(false);
  function closeForNavigation() {
    leavingForPage.current = true;
    setOpen(false);
  }
  const { trigger: triggerRef, queueProfile, afterOpenChange } = useProfileHandoff();
  function closeSheetForProfile(openProfile: () => void) {
    queueProfile(openProfile);
    setOpen(false);
  }
  const titleRef = useRef<HTMLHeadingElement>(null);
  const dockHrefs = workspaceNavigation[active].dock;
  const dockItems = dockHrefs.flatMap((href) => items.find((item) => item.href === href) ?? []);
  const sheetItems = items.filter((item) => !dockHrefs.includes(item.href));
  const otherWorkspaces = workspaces.filter((workspace) => workspace.key !== active);
  const sheetActive = sheetItems.some((item) => item.href === currentHref);

  return (
    <nav ref={dockRef} className="shell-dock" aria-label="Hauptnavigation">
      {dockItems.map((item) => {
        const Icon = item.icon;
        const isCurrent = currentHref === item.href;
        return (
          <Link key={item.href} href={item.href} prefetch={false} onMouseEnter={() => prefetchRoute(item.href)} onFocus={() => prefetchRoute(item.href)} aria-current={isCurrent ? (pathname === item.href ? "page" : "location") : undefined} className="shell-dock-item" data-active={isCurrent || undefined}>
            <span className="shell-dock-icon"><Icon aria-hidden="true" /></span>
            <span className="shell-dock-label">{item.shortLabel ?? item.label}</span>
          </Link>
        );
      })}
      <Sheet modal open={open} onOpenChangeComplete={afterOpenChange} onOpenChange={(next) => {
        if (next) leavingForPage.current = false;
        setOpen(next);
      }}>
        <SheetTrigger ref={triggerRef} className="shell-dock-item" data-active={sheetActive || undefined} aria-label={sheetActive ? "Mehr, aktueller Bereich" : "Mehr"}>
          <span className="shell-dock-icon"><MoreHorizontal aria-hidden="true" /></span>
          <span className="shell-dock-label">Mehr</span>
        </SheetTrigger>
        <SheetContent side="bottom" className="shell-sheet" initialFocus={titleRef} finalFocus={() => leavingForPage.current ? document.getElementById("dashboard-content") : triggerRef.current} dragDismiss showCloseButton={false}>
          <SheetHeader className="shell-sheet-header">
            <SheetTitle ref={titleRef} tabIndex={-1}>Navigation</SheetTitle>
            <SheetClose className="shell-sheet-done">Fertig</SheetClose>
          </SheetHeader>
          <div className="shell-sheet-scroll">
            {navigationGroups(active, sheetItems).map(({ key, label, links }) => (
              <nav key={key} className="shell-nav" aria-label={label}>
                <h3 className="shell-sheet-section">{label}</h3>
                {links.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link key={item.href} href={item.href} prefetch={false} onMouseEnter={() => prefetchRoute(item.href)} onFocus={() => prefetchRoute(item.href)} onNavigate={closeForNavigation} aria-current={currentHref === item.href ? (pathname === item.href ? "page" : "location") : undefined} className="shell-link">
                      <Icon aria-hidden="true" /><span>{item.label}</span>
                    </Link>
                  );
                })}
              </nav>
            ))}
            {otherWorkspaces.length > 0 && (
              <nav className="shell-nav" aria-label="Bereich wechseln">
                <h3 className="shell-sheet-section">Bereich wechseln</h3>
                {otherWorkspaces.map((workspace) => (
                  <Link key={workspace.key} href={workspaceNavigation[workspace.key].home} prefetch={false} onMouseEnter={() => prefetchRoute(workspaceNavigation[workspace.key].home)} onFocus={() => prefetchRoute(workspaceNavigation[workspace.key].home)} onNavigate={closeForNavigation} className="shell-link">
                    <ChevronsUpDown aria-hidden="true" /><span>Zu {workspace.name} wechseln</span>
                  </Link>
                ))}
              </nav>
            )}
            <AccountFoot placement="sheet" closeSheetForProfile={closeSheetForProfile} />
          </div>
        </SheetContent>
      </Sheet>
    </nav>
  );
}

export default function ResponsiveDashboardShell({ children, showReimbursements }: { children: ReactNode; showReimbursements: boolean }) {
  const { can, workspaces } = useAccess();
  const mode = usePresentationMode();
  const pathname = usePathname();
  const router = useRouter();
  const prefetchRoute = useMemo(() => createNavigationPrefetcher(
    (href) => router.prefetch(href),
  ), [router]);

  const active = workspaceOfPath(pathname);
  const { home, items } = workspaceNavigation[active];
  const visibleItems = items.filter((item) => can(item.permission) && (item.permission !== "viewReimbursements" || showReimbursements));
  const currentHref = visibleItems
    .map((item) => item.href)
    .filter((href) => pathname === href || (href !== home && pathname.startsWith(`${href}/`)))
    .sort((a, b) => b.length - a.length)[0];

  return (
    <div className="shell" data-presentation={mode}>
      <a className="shell-skip" href="#dashboard-content">
        Zum Inhalt springen
      </a>
      {mode === "phone" ? null : <SideNavigation pathname={pathname} currentHref={currentHref} items={visibleItems} compact={mode === "tablet"} active={active} workspaces={workspaces} prefetchRoute={prefetchRoute} />}
      <main id="dashboard-content" className="shell-main" tabIndex={-1}>
        {children}
      </main>
      {/* The same tab bar is in the first HTML on phones; CSS picks the frame before hydration.
          A route or breakpoint change also unmounts any outstanding modal/focus trap. */}
      <PhoneNavigation key={`${mode}:${pathname}`} pathname={pathname} currentHref={currentHref} items={visibleItems} active={active} workspaces={workspaces} prefetchRoute={prefetchRoute} />
    </div>
  );
}

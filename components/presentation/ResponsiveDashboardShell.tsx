"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Check, ChevronDown, ChevronsUpDown, CircleHelp, Eye, EyeOff, MoreHorizontal, Moon, PanelLeftClose, PanelLeftOpen, Play, Search, Sun } from "lucide-react";
import AccountMenu from "@/components/account/AccountMenu";
import { useProfileHandoff } from "@/components/account/use-profile-handoff";
import { AbiMark } from "@/components/AbiMark";
import ThemeToggle from "@/components/ThemeToggle";
import { useTheme } from "@/components/theme-provider";
import { Sheet, SheetClose, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useAccess } from "@/components/auth/AccessProvider";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import {
  createNavigationPrefetcher,
  currentOf,
  dockSections,
  helpEntry,
  isHelpPath,
  locate,
  visibleSections,
  workspaceNavigation,
  workspaceOfPath,
  type NavTab,
  type VisibleSection,
} from "@/components/presentation/navigation";
import OnboardingTour from "@/components/onboarding/OnboardingTour";
import { OVERLAY_SELECTOR, requestTour } from "@/components/onboarding/tour-events";
import { SectionTabsProvider, type SectionTabsState } from "@/components/presentation/SectionTabs";
import CommandPalette from "@/components/shell/CommandPalette";
import { pageCommands, type Command } from "@/components/shell/commands";
import { togglePrivacy, toggleSidebar, type SidebarState } from "@/components/shell/preferences";
import { usePagePress } from "@/components/shell/use-page-press";
import { useShellPreferences } from "@/components/shell/use-shell-preferences";
import { WORKSPACE_NAMES, type WorkspaceAccess, type WorkspaceKey } from "@/features/workspaces/registry";
import { usePresentationMode } from "@/hooks/use-presentation-mode";

/*
 * One responsive shell, no topbar:
 *   desktop and iPad → sidebar, either with labels (15rem) or as a slim rail; the person chooses
 *   phone            → dock with the first sections and a "Mehr" sheet
 * Sections with several routes show them as tabs under the page title (kit `Page`).
 * The page scrolls; the navigation stays. Routes and permission checks are shared.
 */

type Prefetch = (href: string) => void;
type Where = { pathname: string; sections: VisibleSection[]; currentKey?: string; prefetchRoute: Prefetch };

function intent(prefetchRoute: Prefetch, href: string) {
  return { href, prefetch: false, onMouseEnter: () => prefetchRoute(href), onFocus: () => prefetchRoute(href) } as const;
}

const subscribeNever = () => () => {};
const readShortcutKey = () => (/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Strg ");

/** "⌘" on Apple devices, "Strg " elsewhere. */
function useShortcutKey() {
  return useSyncExternalStore(subscribeNever, readShortcutKey, () => "Strg ");
}

function NavLinks({ pathname, sections, currentKey, prefetchRoute, label }: Where & { label: string }) {
  return (
    <nav className="shell-nav" aria-label={label}>
      {sections.map((section) => {
        const Icon = section.icon;
        return (
          <Link key={section.key} {...intent(prefetchRoute, section.href)} className="shell-link" aria-current={currentOf(section.href, pathname, section.key === currentKey)}>
            <Icon aria-hidden="true" />
            <span>{section.label}</span>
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

/** Blurs every amount, for showing the screen around. */
function PrivacyToggle({ pressed }: { pressed: boolean }) {
  const Icon = pressed ? EyeOff : Eye;
  return (
    <button type="button" className="shell-row shell-privacy" aria-pressed={pressed} title={pressed ? "Beträge sind verborgen. Antippen zum Anzeigen." : "Beträge verbergen"} onClick={togglePrivacy}>
      <Icon aria-hidden="true" />
      <span className="shell-row-label">Beträge verbergen</span>
      <span className="shell-row-state" aria-hidden="true">{pressed ? "An" : "Aus"}</span>
    </button>
  );
}

/**
 * "Hilfe und Rundgang" in the sidebar foot: the help page, or the welcome tour once more.
 * One entry, so the foot stays short; the choice opens as a small menu.
 */
function HelpMenu({ pathname, rail, prefetchRoute }: { pathname: string; rail: boolean; prefetchRoute: Prefetch }) {
  const trigger = useRef<HTMLButtonElement>(null);
  const onHelp = isHelpPath(pathname);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger ref={trigger} className="shell-row shell-help" data-active={onHelp || undefined} aria-label="Hilfe und Rundgang" title="Hilfe und Rundgang">
        <CircleHelp aria-hidden="true" />
        <span className="shell-row-label">Hilfe und Rundgang</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent side={rail ? "right" : "top"} align="start" className="shell-switch-menu shell-help-menu" aria-label="Hilfe und Rundgang">
        <DropdownMenuItem render={<Link {...intent(prefetchRoute, helpEntry.href)} aria-current={onHelp ? "page" : undefined} />}>
          <CircleHelp aria-hidden="true" />
          <span>Hilfe öffnen</span>
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => requestTour(trigger.current)}>
          <Play aria-hidden="true" />
          <span>Rundgang starten</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

type Switch = { active: WorkspaceKey; workspaces: WorkspaceAccess[] };

/* The brand block. With more than one workspace it opens the list of them. */
function Brand({ active, workspaces, prefetchRoute }: Switch & { prefetchRoute: Prefetch }) {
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
    return <Link {...intent(prefetchRoute, workspaceNavigation[active].home)} className="shell-brand" aria-label="Abi Vault, zur Übersicht">{content}</Link>;
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="shell-brand shell-switch" aria-label={switchLabel} title={switchLabel}>
        {content}
        <ChevronsUpDown className="shell-switch-icon" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="shell-switch-menu" aria-label="Bereich wechseln">
        {workspaces.map((workspace) => (
          <DropdownMenuItem key={workspace.key} render={<Link {...intent(prefetchRoute, workspaceNavigation[workspace.key].home)} aria-current={workspace.key === active ? "true" : undefined} />}>
            <span>{workspace.name}</span>
            {workspace.key === active ? <Check aria-hidden="true" /> : null}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

type SideProps = Where & Switch & { sidebar: SidebarState; privacy: boolean; openSearch: () => void };

function SideNavigation({ sidebar, privacy, openSearch, active, workspaces, ...where }: SideProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [hasMoreBelow, setHasMoreBelow] = useState(false);
  const shortcut = useShortcutKey();
  const rail = sidebar === "rail";
  const toggleLabel = rail ? "Menü ausklappen" : "Menü einklappen";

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
  }, [where.sections, sidebar]);

  return (
    <aside className="shell-side" id="shell-sidebar">
      <div className="shell-side-head">
        <Brand active={active} workspaces={workspaces} prefetchRoute={where.prefetchRoute} />
        <button type="button" className="shell-tool shell-collapse" aria-label={toggleLabel} aria-controls="shell-sidebar" aria-keyshortcuts="Control+B Meta+B" title={`${toggleLabel} (${shortcut}B)`} onClick={toggleSidebar}>
          <PanelLeftClose aria-hidden="true" />
          <PanelLeftOpen aria-hidden="true" />
        </button>
      </div>
      <button type="button" className="shell-row shell-search" aria-haspopup="dialog" aria-keyshortcuts="Control+K Meta+K" title={`Suchen (${shortcut}K)`} onClick={openSearch}>
        <Search aria-hidden="true" />
        <span className="shell-row-label">Suchen</span>
        <kbd aria-hidden="true">{shortcut}K</kbd>
      </button>
      <div className="shell-side-nav-region">
        <div className="shell-side-scroll" ref={scrollRef}>
          <NavLinks {...where} label={WORKSPACE_NAMES[active]} />
        </div>
        {hasMoreBelow ? <span className="shell-scroll-cue" aria-hidden="true"><ChevronDown /></span> : null}
      </div>
      <div className="shell-side-end">
        <PrivacyToggle pressed={privacy} />
        <HelpMenu pathname={where.pathname} rail={rail} prefetchRoute={where.prefetchRoute} />
        <AccountFoot placement="sidebar" />
      </div>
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

type PhoneProps = Where & Switch & { privacy: boolean; openSearch: () => void };

function SheetLink({ tab, pathname, current, prefetchRoute, onNavigate }: { tab: NavTab; pathname: string; current: boolean; prefetchRoute: Prefetch; onNavigate: () => void }) {
  const Icon = tab.icon;
  return (
    <Link {...intent(prefetchRoute, tab.href)} onNavigate={onNavigate} aria-current={currentOf(tab.href, pathname, current)} className="shell-link">
      <Icon aria-hidden="true" /><span>{tab.label}</span>
    </Link>
  );
}

function PhoneNavigation({ pathname, sections, currentKey, currentHref, privacy, openSearch, active, workspaces, prefetchRoute }: PhoneProps & { currentHref?: string }) {
  const dockRef = usePhoneDockRef();
  const [open, setOpen] = useState(false);
  const leavingForPage = useRef(false);
  function closeForNavigation() {
    leavingForPage.current = true;
    setOpen(false);
  }
  const { trigger: triggerRef, queueProfile, afterOpenChange } = useProfileHandoff();
  /* Whatever opens next waits until the sheet and its focus trap are gone. */
  function closeSheetThen(next: () => void) {
    queueProfile(next);
    setOpen(false);
  }
  const titleRef = useRef<HTMLHeadingElement>(null);
  const { dock, more } = dockSections(sections);
  /* A section with several routes gets its own heading; single routes share one list. */
  const grouped = more.filter((section) => section.tabs.length > 1);
  const single = more.filter((section) => section.tabs.length === 1);
  const otherWorkspaces = workspaces.filter((workspace) => workspace.key !== active);
  const onHelp = isHelpPath(pathname);
  const sheetActive = more.some((section) => section.key === currentKey) || onHelp;
  const helpTab: NavTab = { label: helpEntry.label, href: helpEntry.href, icon: helpEntry.icon, permission: "viewTransparency" };
  const moreLabel = ["Mehr", sheetActive ? "aktueller Bereich" : null, privacy ? "Beträge verborgen" : null].filter(Boolean).join(", ");
  const link = (tab: NavTab) => (
    <SheetLink key={tab.href} tab={tab} pathname={pathname} current={tab.href === currentHref || (onHelp && tab.href === helpEntry.href)} prefetchRoute={prefetchRoute} onNavigate={closeForNavigation} />
  );

  return (
    <nav ref={dockRef} className="shell-dock" aria-label="Hauptnavigation">
      {dock.map((section) => {
        const Icon = section.icon;
        const isCurrent = section.key === currentKey;
        return (
          <Link key={section.key} {...intent(prefetchRoute, section.href)} aria-current={currentOf(section.href, pathname, isCurrent)} className="shell-dock-item" data-active={isCurrent || undefined}>
            <span className="shell-dock-icon"><Icon aria-hidden="true" /></span>
            <span className="shell-dock-label">{section.label}</span>
          </Link>
        );
      })}
      <Sheet modal open={open} onOpenChangeComplete={afterOpenChange} onOpenChange={(next) => {
        if (next) leavingForPage.current = false;
        setOpen(next);
      }}>
        <SheetTrigger ref={triggerRef} className="shell-dock-item" data-active={sheetActive || undefined} aria-label={moreLabel}>
          <span className="shell-dock-icon">
            <MoreHorizontal aria-hidden="true" />
            {privacy ? <EyeOff className="shell-dock-badge" aria-hidden="true" /> : null}
          </span>
          <span className="shell-dock-label">Mehr</span>
        </SheetTrigger>
        <SheetContent side="bottom" className="shell-sheet" initialFocus={titleRef} finalFocus={() => leavingForPage.current ? document.getElementById("dashboard-content") : triggerRef.current} dragDismiss showCloseButton={false}>
          <SheetHeader className="shell-sheet-header">
            <SheetTitle ref={titleRef} tabIndex={-1}>Mehr</SheetTitle>
            <SheetClose className="shell-sheet-done">Fertig</SheetClose>
          </SheetHeader>
          <div className="shell-sheet-scroll">
            <button type="button" className="shell-sheet-search" aria-haspopup="dialog" onClick={() => closeSheetThen(openSearch)}>
              <Search aria-hidden="true" /><span>Seite oder Aktion suchen</span>
            </button>
            {grouped.map((section) => (
              <nav key={section.key} className="shell-nav" aria-label={section.label}>
                <h3 className="shell-sheet-section">{section.label}</h3>
                <div className="shell-sheet-links">{section.tabs.map(link)}</div>
              </nav>
            ))}
            {single.length > 0 && (
              <nav className="shell-nav" aria-label="Weitere Seiten">
                <h3 className="shell-sheet-section">Weitere Seiten</h3>
                <div className="shell-sheet-links">{single.map((section) => link({ ...section.tabs[0], label: section.label }))}</div>
              </nav>
            )}
            {otherWorkspaces.length > 0 && (
              <nav className="shell-nav" aria-label="Bereich wechseln">
                <h3 className="shell-sheet-section">Bereich wechseln</h3>
                {otherWorkspaces.map((workspace) => (
                  <Link key={workspace.key} {...intent(prefetchRoute, workspaceNavigation[workspace.key].home)} onNavigate={closeForNavigation} className="shell-link">
                    <ChevronsUpDown aria-hidden="true" /><span>Zu {workspace.name} wechseln</span>
                  </Link>
                ))}
              </nav>
            )}
            <nav className="shell-nav" aria-label="Hilfe und Rundgang">
              <h3 className="shell-sheet-section">Hilfe und Rundgang</h3>
              <div className="shell-sheet-links">
                {link(helpTab)}
                <button type="button" className="shell-link" onClick={() => closeSheetThen(() => requestTour(triggerRef.current))}>
                  <Play aria-hidden="true" /><span>Rundgang starten</span>
                </button>
              </div>
            </nav>
            <div className="shell-sheet-end">
              <PrivacyToggle pressed={privacy} />
              <AccountFoot placement="sheet" closeSheetForProfile={closeSheetThen} />
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </nav>
  );
}

const MODAL = OVERLAY_SELECTOR;

function isTyping(target: EventTarget | null) {
  return target instanceof HTMLElement && (target.isContentEditable || target.matches("input, textarea, select"));
}

/** Quick search, its keyboard shortcuts, and what happens when an entry is chosen. */
function useQuickSearch({ pathname, phone, privacy, sidebar, showReimbursements }: { pathname: string; phone: boolean; privacy: boolean; sidebar: SidebarState; showReimbursements: boolean }) {
  const { can, workspaces } = useAccess();
  const { dark, toggleTheme } = useTheme();
  const router = useRouter();
  const press = usePagePress(pathname);
  const [open, setOpen] = useState(false);
  const openSearch = useCallback(() => setOpen(true), []);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey || event.repeat || event.defaultPrevented) return;
      const key = event.key.toLowerCase();
      if (key === "k") {
        event.preventDefault();
        /* Never on top of a form: navigating away from there would throw its input away. */
        if (open) setOpen(false);
        else if (!document.querySelector(MODAL)) setOpen(true);
      } else if (key === "b" && !phone && !isTyping(event.target) && !document.querySelector(MODAL)) {
        event.preventDefault();
        toggleSidebar();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, phone]);

  const commands = useMemo<Command[]>(() => {
    if (!open) return [];
    const view: Command[] = [
      { id: "view:privacy", group: "Ansicht", label: privacy ? "Beträge anzeigen" : "Beträge verbergen", icon: privacy ? Eye : EyeOff, keywords: "privat unscharf sichtschutz geld", run: "privacy" },
      { id: "view:theme", group: "Ansicht", label: dark ? "Helles Design" : "Dunkles Design", icon: dark ? Sun : Moon, keywords: "dark light modus farbe", run: "theme" },
    ];
    if (!phone) view.push({ id: "view:sidebar", group: "Ansicht", label: sidebar === "rail" ? "Menü ausklappen" : "Menü einklappen", icon: sidebar === "rail" ? PanelLeftOpen : PanelLeftClose, keywords: "seitenleiste sidebar navigation", run: "sidebar" });
    return [...pageCommands(workspaces.map((workspace) => workspace.key), { can, showReimbursements }), ...view];
  }, [open, privacy, dark, sidebar, phone, workspaces, can, showReimbursements]);

  function run(command: Command) {
    setOpen(false);
    if (command.run === "privacy") togglePrivacy();
    else if (command.run === "theme") toggleTheme();
    else if (command.run === "sidebar") toggleSidebar();
    /* Wait until search has played its exit motion and handed focus back; the tour then remembers where to return. */
    else if (command.run === "tour") window.setTimeout(() => requestTour(), 280);
    else if (command.href) {
      if (command.href !== pathname) router.push(command.href);
      if (command.press) press({ href: command.href, press: command.press });
      /* After the dialog has handed focus back, move it on to the page. An action opens its own dialog. */
      else if (command.group === "Seiten" || command.group === "Hilfe") window.setTimeout(() => document.getElementById("dashboard-content")?.focus({ preventScroll: true }), 60);
    }
  }

  return { openSearch, palette: open ? <CommandPalette commands={commands} onClose={() => setOpen(false)} onRun={run} /> : null };
}

export default function ResponsiveDashboardShell({ children, showReimbursements }: { children: ReactNode; showReimbursements: boolean }) {
  const { can, workspaces } = useAccess();
  const mode = usePresentationMode();
  const pathname = usePathname();
  const router = useRouter();
  const prefetchRoute = useMemo(() => createNavigationPrefetcher(
    (href) => router.prefetch(href),
  ), [router]);
  const { sidebar, privacy } = useShellPreferences();
  const { openSearch, palette } = useQuickSearch({ pathname, phone: mode === "phone", privacy, sidebar, showReimbursements });

  /* The help page belongs to no workspace: the menu stays the one the person came from. */
  const pathWorkspace = workspaceOfPath(pathname);
  const [lastWorkspace, setLastWorkspace] = useState<WorkspaceKey>(pathWorkspace);
  const onHelp = isHelpPath(pathname);
  if (!onHelp && lastWorkspace !== pathWorkspace) setLastWorkspace(pathWorkspace);
  const active = onHelp ? lastWorkspace : pathWorkspace;
  const sections = useMemo(() => visibleSections(active, { can, showReimbursements }), [active, can, showReimbursements]);
  const here = locate(sections, workspaceNavigation[active].home, pathname);
  const currentKey = here?.section.key;
  const currentHref = here?.tab.href;

  const sectionTabs = useMemo<SectionTabsState | null>(() => {
    const section = sections.find((candidate) => candidate.key === currentKey);
    return section && currentHref ? { section: section.label, tabs: section.tabs, activeHref: currentHref, pathname, prefetch: prefetchRoute } : null;
  }, [sections, currentKey, currentHref, pathname, prefetchRoute]);

  const where = { pathname, sections, currentKey, prefetchRoute, active, workspaces, privacy, openSearch };

  return (
    <div className="shell" data-presentation={mode}>
      <a className="shell-skip" href="#dashboard-content">
        Zum Inhalt springen
      </a>
      {mode === "phone" ? null : <SideNavigation {...where} sidebar={sidebar} />}
      <main id="dashboard-content" className="shell-main" tabIndex={-1}>
        <SectionTabsProvider value={sectionTabs}>{children}</SectionTabsProvider>
      </main>
      {/* The same tab bar is in the first HTML on phones; CSS picks the frame before hydration.
          A route or breakpoint change also unmounts any outstanding modal/focus trap. */}
      <PhoneNavigation key={`${mode}:${pathname}`} {...where} currentHref={currentHref} />
      {palette}
      <OnboardingTour showReimbursements={showReimbursements} />
    </div>
  );
}

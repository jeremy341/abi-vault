"use client";

import Link from "next/link";
import { createContext, useContext, useEffect, useRef, type ReactNode } from "react";
import { currentOf } from "./navigation";

/*
 * The second level of the navigation: the routes of the current section, under the page title.
 * The shell works out which tabs the viewer may open and hands them down, so a `Page` outside
 * the shell (sign-in, tests, previews) simply shows none and needs no router.
 */

export type SectionTabsState = {
  /** Name of the section, for the landmark. */
  section: string;
  tabs: ReadonlyArray<{ label: string; href: string }>;
  activeHref: string;
  pathname: string;
  prefetch: (href: string) => void;
};

const SectionTabsContext = createContext<SectionTabsState | null>(null);

export function SectionTabsProvider({ value, children }: { value: SectionTabsState | null; children: ReactNode }) {
  return <SectionTabsContext.Provider value={value}>{children}</SectionTabsContext.Provider>;
}

export function SectionTabs() {
  const state = useContext(SectionTabsContext);
  /* One tab is no choice, so there is no bar. */
  if (!state || state.tabs.length < 2) return null;
  return <SectionTabsBar {...state} />;
}

function SectionTabsBar({ section, tabs, activeHref, pathname, prefetch }: SectionTabsState) {
  const scroller = useRef<HTMLElement>(null);

  useEffect(() => {
    const bar = scroller.current;
    if (!bar) return;
    /* Marks the edges that hide more tabs, so the fade only shows where there is something. */
    const edges = () => {
      bar.toggleAttribute("data-more-start", bar.scrollLeft > 1);
      bar.toggleAttribute("data-more-end", bar.scrollLeft + bar.clientWidth < bar.scrollWidth - 1);
    };
    /* Bring the open tab into view without ever moving the page itself. */
    const active = bar.querySelector<HTMLElement>("[aria-current]");
    if (active) {
      const box = bar.getBoundingClientRect();
      const item = active.getBoundingClientRect();
      if (item.left < box.left || item.right > box.right) {
        bar.scrollLeft += item.left - box.left - (box.width - item.width) / 2;
      }
    }
    edges();
    bar.addEventListener("scroll", edges, { passive: true });
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(edges);
    observer?.observe(bar);
    return () => {
      bar.removeEventListener("scroll", edges);
      observer?.disconnect();
    };
  }, [activeHref, tabs.length]);

  return (
    <nav ref={scroller} className="section-tabs" aria-label={`Bereich ${section}`}>
      <ul>
        {tabs.map((tab) => (
          <li key={tab.href}>
            <Link
              href={tab.href}
              prefetch={false}
              onMouseEnter={() => prefetch(tab.href)}
              onFocus={() => prefetch(tab.href)}
              className="section-tab"
              aria-current={currentOf(tab.href, pathname, tab.href === activeHref)}
            >
              {/* The hidden copy reserves the bold width, so tabs do not shift when one opens. */}
              <span data-label={tab.label}>{tab.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

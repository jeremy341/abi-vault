import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Page } from "@/components/kit";
import { SectionTabsProvider, type SectionTabsState } from "./SectionTabs";

const state: SectionTabsState = {
  section: "Buchungen",
  tabs: [{ label: "Transaktionen", href: "/dashboard/transactions" }, { label: "Belege", href: "/dashboard/receipts" }],
  activeHref: "/dashboard/receipts",
  pathname: "/dashboard/receipts",
  prefetch: () => undefined,
};
const render = (value: SectionTabsState | null) => renderToStaticMarkup(
  <SectionTabsProvider value={value}><Page title="Belege"><p>Inhalt</p></Page></SectionTabsProvider>,
);

describe("section tabs on a Page", () => {
  it("needs neither router nor access context", () => {
    const markup = renderToStaticMarkup(<Page title="Belege" />);
    expect(markup).not.toContain("section-tabs");
  });

  it("sits between the header and the content and marks the open tab", () => {
    const markup = render(state);
    expect(markup).toContain('aria-label="Bereich Buchungen"');
    expect(markup.indexOf("</header>")).toBeLessThan(markup.indexOf("section-tabs"));
    expect(markup.indexOf("section-tabs")).toBeLessThan(markup.indexOf("Inhalt"));
    expect(markup.match(/aria-current="page"/g)).toHaveLength(1);
    expect(markup).toMatch(/aria-current="page"[^>]*href="\/dashboard\/receipts"|href="\/dashboard\/receipts"[^>]*aria-current="page"/);
  });

  it("marks the tab as a location on a page below it", () => {
    expect(render({ ...state, pathname: "/dashboard/receipts/x" })).toContain('aria-current="location"');
  });

  it("shows no bar for a single tab", () => {
    expect(render({ ...state, tabs: state.tabs.slice(0, 1) })).not.toContain("section-tabs");
  });
});

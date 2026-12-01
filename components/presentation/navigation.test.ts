import { describe, expect, it } from "vitest";
import { navigationGroups, workspaceNavigation } from "./navigation";

describe("finance navigation", () => {
  const { items, dock } = workspaceNavigation.finance;

  it("keeps the original dock destinations visible outside the disclosures", () => {
    const groups = navigationGroups("finance", items);
    expect(groups.map(group => group.label)).toEqual(["Finanzen", "Verwaltung", "Einstellungen"]);
    expect(groups[0].links.map(item => item.href)).toEqual(dock);
    expect(dock).toEqual(["/dashboard", "/dashboard/transactions", "/dashboard/receipts", "/dashboard/funds"]);
    expect(groups.flatMap(group => group.links)).toHaveLength(items.length);
  });

  it("groups only allowed links, without empty settings sections", () => {
    const allowed = items.filter(item => item.permission === "viewTransparency");
    const groups = navigationGroups("finance", allowed);
    expect(groups.map(group => group.label)).toEqual(["Finanzen", "Verwaltung"]);
    expect(groups[1].links.map(item => item.href)).toEqual(["/dashboard/reports"]);
    expect(navigationGroups("finance", [])).toEqual([]);
  });

  it("splits finance overflow into management and settings without duplicating dock links", () => {
    const overflow = items.filter(item => !dock.includes(item.href));
    const groups = navigationGroups("finance", overflow);
    expect(groups.map(group => group.label)).toEqual(["Verwaltung", "Einstellungen"]);
    expect(groups[1].links.map(item => item.href)).toEqual([
      "/dashboard/connections", "/dashboard/admin", "/dashboard/settings",
    ]);
  });

  it("preserves sponsoring's own destinations and group labels", () => {
    const { items, dock } = workspaceNavigation.sponsoring;
    const groups = navigationGroups("sponsoring", items.filter(item => !dock.includes(item.href)));
    expect(groups.map(group => group.label)).toEqual(["Sponsoring", "Verwaltung"]);
    expect(groups.flatMap(group => group.links.map(item => item.label))).toEqual(["Pipeline", "Pakete", "Vorlagen", "Team"]);
  });
});

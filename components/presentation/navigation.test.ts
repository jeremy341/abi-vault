import { describe, expect, it, vi } from "vitest";
import { createNavigationPrefetcher, navigationGroups, workspaceNavigation } from "./navigation";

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

  it("provides compact tablet labels without changing phone labels", () => {
    expect(items.every(item => item.compactLabel?.length)).toBe(true);
    expect(workspaceNavigation.sponsoring.items.every(item => item.compactLabel?.length)).toBe(true);
    expect(items.find(item => item.href === "/dashboard/transactions")?.label).toBe("Transaktionen");
    expect(items.find(item => item.href === "/dashboard/transactions")?.shortLabel).toBe("Buchungen");
    expect(items.find(item => item.href === "/dashboard/transactions")?.compactLabel).toBe("Buch.");
  });
});

describe("navigation prefetch", () => {
  it("deduplicates responsive variants and allows a stale route to prefetch again", () => {
    const now = vi.spyOn(Date, "now").mockReturnValue(100_000);
    const prefetch = vi.fn();
    const onIntent = createNavigationPrefetcher(prefetch);

    // The same destination can exist in the tablet rail, phone dock, and phone sheet.
    onIntent("/dashboard/transactions");
    onIntent("/dashboard/transactions");
    onIntent("/dashboard/receipts");

    expect(prefetch.mock.calls).toEqual([["/dashboard/transactions"], ["/dashboard/receipts"]]);
    now.mockReturnValue(131_000);
    onIntent("/dashboard/transactions");
    expect(prefetch.mock.calls).toEqual([
      "/dashboard/transactions", "/dashboard/receipts", "/dashboard/transactions",
    ].map((href) => [href]));
    now.mockRestore();
  });
});

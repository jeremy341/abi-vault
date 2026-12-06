import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { hasPermission, permissionsForAccess, type AppRole, type Permission } from "@/features/auth/permissions";
import { WORKSPACE_KEYS, workspacePermissionsOf } from "@/features/workspaces/registry";
import { createNavigationPrefetcher, currentOf, dockSections, helpEntry, isHelpPath, locate, visibleSections, workspaceNavigation, workspaceOfPath } from "./navigation";

const viewer = (role: AppRole, { auditor = false, showReimbursements = true } = {}) => {
  const allowed = new Set<Permission>([...permissionsForAccess(role, auditor), ...workspacePermissionsOf("viewer")]);
  return { can: (permission: Permission) => allowed.has(permission), showReimbursements };
};
const outline = (sections: ReturnType<typeof visibleSections>) =>
  Object.fromEntries(sections.map((section) => [section.label, section.tabs.map((tab) => tab.label)]));

describe("information architecture", () => {
  it("gives an admin seven finance sections with their tabs", () => {
    expect(outline(visibleSections("finance", viewer("admin")))).toEqual({
      "Übersicht": ["Übersicht"],
      Buchungen: ["Transaktionen", "Erstattungen"],
      Belege: ["Belege"],
      Kassen: ["Kassen", "Bankverbindungen"],
      Planung: ["Ziele", "Beiträge"],
      Berichte: ["Auswertung", "Kassenbericht"],
      Abschluss: ["Monatsabschluss"],
      Prüfung: ["Prüfung"],
      Verwaltung: ["Personen", "Sperren und Verlauf", "Einstellungen"],
    });
  });

  it("gives sponsoring five sections", () => {
    expect(outline(visibleSections("sponsoring", viewer("student")))).toEqual({
      "Übersicht": ["Übersicht"],
      Firmen: ["Liste", "Pipeline", "Verlauf"],
      Aufgaben: ["Aufgaben"],
      Angebote: ["Pakete", "Vorlagen"],
      Team: ["Team"],
    });
  });

  it("gives a supervisor no admin-only tabs", () => {
    const sections = outline(visibleSections("finance", viewer("supervisor")));
    expect(sections.Berichte).toEqual(["Auswertung", "Kassenbericht"]);
    expect(sections.Verwaltung).toEqual(["Personen", "Einstellungen"]);
  });

  it("shows students only transparency sections and never a private tab", () => {
    expect(outline(visibleSections("finance", viewer("student")))).toEqual({
      "Übersicht": ["Übersicht"],
      Buchungen: ["Transaktionen", "Erstattungen"],
      Planung: ["Ziele", "Beiträge"],
      Berichte: ["Auswertung"],
    });
    expect(outline(visibleSections("finance", viewer("student", { auditor: true }))).Prüfung).toEqual(["Prüfung"]);
  });

  it("offers reimbursements only where the feature is on", () => {
    const sections = visibleSections("finance", viewer("admin", { showReimbursements: false }));
    expect(outline(sections).Buchungen).toEqual(["Transaktionen"]);
  });

  it("sends a section to the first tab the viewer may open", () => {
    const onlyAudit = visibleSections("finance", { can: (permission) => permission === "viewAuditArea", showReimbursements: false });
    expect(onlyAudit.map((section) => [section.label, section.href])).toEqual([["Prüfung", "/dashboard/audit"]]);
    expect(visibleSections("finance", { can: () => false, showReimbursements: true })).toEqual([]);
  });

  it("never offers a tab whose permission the class role lacks", () => {
    for (const role of ["admin", "supervisor", "student"] as const) {
      for (const section of visibleSections("finance", viewer(role))) {
        for (const tab of section.tabs) expect(hasPermission(role, tab.permission as never)).toBe(true);
      }
    }
  });

  it("only names routes that exist, each once", () => {
    const hrefs = WORKSPACE_KEYS.flatMap((key) => workspaceNavigation[key].sections.flatMap((section) =>
      section.tabs.flatMap((tab) => [tab.href, ...(tab.pages ?? []).map((page) => page.href)])));
    expect(new Set(hrefs).size).toBe(hrefs.length);
    for (const href of hrefs) expect(existsSync(path.join(process.cwd(), "app", href, "page.tsx")), href).toBe(true);
  });
});

describe("where a route belongs", () => {
  const finance = visibleSections("finance", viewer("admin"));
  const at = (pathname: string) => {
    const found = locate(finance, "/dashboard", pathname);
    return found ? `${found.section.label} / ${found.tab.label}` : null;
  };

  it.each([
    ["/dashboard", "Übersicht / Übersicht"],
    ["/dashboard/transactions", "Buchungen / Transaktionen"],
    ["/dashboard/receipts", "Belege / Belege"],
    ["/dashboard/reimbursements", "Buchungen / Erstattungen"],
    ["/dashboard/funds", "Kassen / Kassen"],
    ["/dashboard/connections", "Kassen / Bankverbindungen"],
    ["/dashboard/goals", "Planung / Ziele"],
    ["/dashboard/contributions", "Planung / Beiträge"],
    ["/dashboard/reports", "Berichte / Auswertung"],
    ["/dashboard/reports/kassenbericht", "Berichte / Kassenbericht"],
    ["/dashboard/periods", "Abschluss / Monatsabschluss"],
    ["/dashboard/audit", "Prüfung / Prüfung"],
    ["/dashboard/audit/log", "Prüfung / Prüfung"],
    ["/dashboard/people", "Verwaltung / Personen"],
    ["/dashboard/admin", "Verwaltung / Sperren und Verlauf"],
    ["/dashboard/settings", "Verwaltung / Einstellungen"],
  ])("%s is %s", (pathname, expected) => expect(at(pathname)).toBe(expected));

  it("does not let the overview or a look-alike prefix claim other routes", () => {
    expect(at("/dashboard/unknown")).toBeNull();
    expect(at("/dashboard/reportsextra")).toBeNull();
  });

  it.each([
    ["/dashboard/w/sponsoring", "Übersicht"],
    ["/dashboard/w/sponsoring/pipeline", "Firmen"],
    ["/dashboard/w/sponsoring/activity", "Firmen"],
    ["/dashboard/w/sponsoring/templates", "Angebote"],
    ["/dashboard/w/sponsoring/team", "Team"],
  ])("%s sits under %s", (pathname, section) => {
    expect(workspaceOfPath(pathname)).toBe("sponsoring");
    expect(locate(visibleSections("sponsoring", viewer("admin")), "/dashboard/w/sponsoring", pathname)?.section.label).toBe(section);
  });

  it("marks the page itself differently from something above it", () => {
    expect(currentOf("/dashboard/audit", "/dashboard/audit", true)).toBe("page");
    expect(currentOf("/dashboard/audit", "/dashboard/audit/log", true)).toBe("location");
    expect(currentOf("/dashboard/audit", "/dashboard/goals", false)).toBeUndefined();
  });
});

describe("Hilfe", () => {
  it("is one fixed route that no section, tab or dock slot owns", () => {
    expect(helpEntry).toMatchObject({ label: "Hilfe", href: "/dashboard/help" });
    const hrefs = WORKSPACE_KEYS.flatMap((key) => workspaceNavigation[key].sections.flatMap((section) => section.tabs.map((tab) => tab.href)));
    expect(hrefs).not.toContain(helpEntry.href);
  });

  it("is active on its own page and below it, and nowhere else", () => {
    expect(isHelpPath("/dashboard/help")).toBe(true);
    expect(isHelpPath("/dashboard/help/begriffe")).toBe(true);
    expect(isHelpPath("/dashboard/helpful")).toBe(false);
    expect(isHelpPath("/dashboard")).toBe(false);
  });

  it("belongs to no section of any role, so no tab bar and no dock slot appear for it", () => {
    for (const role of ["admin", "supervisor", "student"] as const) {
      const finance = visibleSections("finance", viewer(role));
      expect(locate(finance, "/dashboard", helpEntry.href)).toBeUndefined();
    }
  });
});

describe("phone dock", () => {
  const labels = (role: AppRole) => {
    const { dock, more } = dockSections(visibleSections("finance", viewer(role)));
    return [dock.map((section) => section.label), more.map((section) => section.label)];
  };

  it("takes the first four sections the viewer has and leaves the rest to Mehr", () => {
    expect(labels("admin")).toEqual([["Übersicht", "Buchungen", "Belege", "Kassen"], ["Planung", "Berichte", "Abschluss", "Prüfung", "Verwaltung"]]);
    expect(labels("student")).toEqual([["Übersicht", "Buchungen", "Planung", "Berichte"], []]);
  });
});

describe("navigation prefetch", () => {
  it("deduplicates responsive variants and allows a stale route to prefetch again", () => {
    const now = vi.spyOn(Date, "now").mockReturnValue(100_000);
    const prefetch = vi.fn();
    const onIntent = createNavigationPrefetcher(prefetch);

    // The same destination can exist in the sidebar, section tabs, phone dock, and phone sheet.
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

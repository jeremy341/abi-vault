import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { permissionsForAccess, type AppRole, type Permission } from "@/features/auth/permissions";
import { workspacePermissionsOf, type WorkspaceRole } from "@/features/workspaces/registry";
import { QUICK_ACTIONS, normalizeQuery, pageCommands, searchCommands } from "./commands";

const viewer = (role: AppRole, workspace?: WorkspaceRole) => {
  const allowed = new Set<Permission>([...permissionsForAccess(role, false), ...(workspace ? workspacePermissionsOf(workspace) : [])]);
  return { can: (permission: Permission) => allowed.has(permission), showReimbursements: false };
};
const labels = (commands: { label: string }[]) => commands.map((command) => command.label);

describe("quick search contents", () => {
  it("offers a student no booking action, private page or other workspace", () => {
    const commands = pageCommands(["finance"], viewer("student"));
    expect(commands.filter((command) => command.group === "Aktionen")).toEqual([]);
    expect(labels(commands.filter((command) => command.group !== "Hilfe"))).toEqual(["Übersicht", "Transaktionen", "Ziele", "Beiträge", "Auswertung"]);
  });

  it("offers every role the help page and the tour, and nothing else under Hilfe", () => {
    for (const role of ["admin", "supervisor", "student"] as const) {
      const help = pageCommands(["finance"], viewer(role)).filter((command) => command.group === "Hilfe");
      expect(help.map((command) => [command.label, command.href ?? command.run])).toEqual([["Hilfe öffnen", "/dashboard/help"], ["Rundgang starten", "tour"]]);
    }
  });

  it("lists the help entries once, however many workspaces a person has", () => {
    const help = pageCommands(["finance", "sponsoring"], viewer("admin", "lead")).filter((command) => command.group === "Hilfe");
    expect(help).toHaveLength(2);
  });

  it("finds the tour and the help page by their names and by plain words", () => {
    const commands = pageCommands(["finance"], viewer("student"));
    expect(searchCommands(commands, "rundgang")[0].label).toBe("Rundgang starten");
    expect(searchCommands(commands, "hilfe")[0].label).toBe("Hilfe öffnen");
    expect(labels(searchCommands(commands, "willkommen"))).toContain("Rundgang starten");
    expect(searchCommands(commands, "").at(-1)?.group).toBe("Hilfe");
  });

  it("offers the committee actions and audit pages only to who may open them", () => {
    const supervisor = labels(pageCommands(["finance"], viewer("supervisor")));
    expect(supervisor).toEqual(expect.arrayContaining(["Einnahme erfassen", "Ausgabe erfassen", "Beleg hochladen", "Kasse zählen", "Ziel hinzufügen"]));
    expect(supervisor).not.toContain("Änderungsverlauf");
    expect(supervisor).not.toContain("Firma hinzufügen");
    expect(labels(pageCommands(["finance"], viewer("admin")))).toContain("Änderungsverlauf");
  });

  it("includes another workspace according to the workspace role", () => {
    expect(labels(pageCommands(["finance", "sponsoring"], viewer("student", "viewer")))).toEqual(expect.arrayContaining(["Pipeline", "Pakete"]));
    expect(labels(pageCommands(["finance", "sponsoring"], viewer("student", "viewer")))).not.toContain("Firma hinzufügen");
    expect(labels(pageCommands(["finance", "sponsoring"], viewer("student", "member")))).toContain("Firma hinzufügen");
  });

  it("gives every entry its own id", () => {
    const ids = pageCommands(["finance", "sponsoring"], viewer("admin", "lead")).map((command) => command.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("only points quick actions at existing pages", () => {
    for (const action of QUICK_ACTIONS) expect(existsSync(path.join(process.cwd(), "app", action.href.split("?")[0], "page.tsx")), action.href).toBe(true);
  });

  it("finds both booking actions under the words of the page button", () => {
    expect(labels(searchCommands(pageCommands(["finance"], viewer("admin")), "transaktion erfassen"))).toEqual(["Einnahme erfassen", "Ausgabe erfassen"]);
  });

  it("offers a reimbursement only where the feature is on", () => {
    expect(labels(pageCommands(["finance"], viewer("student")))).not.toContain("Erstattung beantragen");
    expect(labels(pageCommands(["finance"], { ...viewer("student"), showReimbursements: true }))).toContain("Erstattung beantragen");
  });
});

describe("quick search matching", () => {
  const commands = pageCommands(["finance", "sponsoring"], viewer("admin", "lead"));

  it("treats umlauts, their spellings and plain letters alike", () => {
    expect(normalizeQuery("Prüfung")).toBe(normalizeQuery("pruefung"));
    expect(searchCommands(commands, "zeitraume")[0].label).toBe("Monatsabschluss");
  });

  it("finds pages by keyword and requires every word", () => {
    expect(labels(searchCommands(commands, "quittung"))).toContain("Belege");
    expect(labels(searchCommands(commands, "prüfung kassen"))).toContain("Prüfung: Kassenzählungen");
    expect(searchCommands(commands, "gibtesnicht")).toEqual([]);
  });

  it("puts the best label match first", () => {
    expect(searchCommands(commands, "ziele")[0].label).toBe("Ziele");
    expect(searchCommands(commands, "pipe")[0].label).toBe("Pipeline");
    expect(searchCommands(commands, "kasse z")[0].label).toBe("Kasse zählen");
  });
});

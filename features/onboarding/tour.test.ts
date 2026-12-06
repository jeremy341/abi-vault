import { describe, expect, it } from "vitest";
import { permissionsForAccess, type AppRole, type Permission } from "@/features/auth/permissions";
import { visibleSections } from "@/components/presentation/navigation";
import { workspacePermissionsOf, type WorkspaceRole } from "@/features/workspaces/registry";
import { HELP_HREF, joinGerman, sponsoringLevel, tourSteps, type TourStep, type TourViewer } from "./tour";

function viewer(role: AppRole | null, { sponsoring, auditor = false }: { sponsoring?: WorkspaceRole; auditor?: boolean } = {}): TourViewer {
  const allowed = new Set<Permission>([...permissionsForAccess(role, auditor), ...(sponsoring ? workspacePermissionsOf(sponsoring) : [])]);
  const can = (permission: Permission) => allowed.has(permission);
  return {
    role,
    can,
    workspaces: [{ key: "finance" as const }, ...(sponsoring ? [{ key: "sponsoring" as const }] : [])],
    visibleSectionLabels: visibleSections("finance", { can, showReimbursements: false }).map((section) => section.label),
  };
}
const ids = (steps: TourStep[]) => steps.map((step) => step.id);
const sentences = (text: string) => text.split(/(?<=[.!?])\s+/).filter(Boolean);

describe("tour steps per role", () => {
  it("gives a class admin the committee tour", () => {
    expect(ids(tourSteps(viewer("admin")))).toEqual(["welcome", "bookings", "receipts", "roles", "where"]);
  });

  it("gives a supervisor the same steps with their own words", () => {
    const admin = tourSteps(viewer("admin"));
    const supervisor = tourSteps(viewer("supervisor"));
    expect(ids(supervisor)).toEqual(ids(admin));
    expect(supervisor.find((step) => step.id === "roles")?.text).toContain("Finanzteam");
    expect(admin.find((step) => step.id === "roles")?.text).toContain("Du bist Admin");
    expect(supervisor.find((step) => step.id === "roles")?.picture).toEqual({ kind: "roles", you: "supervisor" });
  });

  it("gives a student a read-only tour that says what they see and why not more", () => {
    const steps = tourSteps(viewer("student"));
    expect(ids(steps)).toEqual(["welcome", "view", "bookings", "goals", "where"]);
    const view = steps.find((step) => step.id === "view");
    expect(view?.text).toBe("Du siehst Übersicht, Buchungen, Planung und Berichte. Private Belege und die Kassen sehen nur die, die das Geld verwalten, damit nichts Privates offenliegt.");
    expect(view?.picture).toEqual({ kind: "view", visible: ["Buchungen", "Planung", "Berichte"], hidden: ["Belege", "Kassen"] });
  });

  it("gives nobody without a class role a tour", () => {
    expect(tourSteps(viewer(null))).toEqual([]);
  });

  it("keeps every tour between 4 and 6 steps", () => {
    for (const role of ["admin", "supervisor", "student"] as const) {
      for (const sponsoring of [undefined, "viewer", "member", "lead"] as const) {
        const count = tourSteps(viewer(role, { sponsoring })).length;
        expect(count, `${role} ${sponsoring}`).toBeGreaterThanOrEqual(4);
        expect(count, `${role} ${sponsoring}`).toBeLessThanOrEqual(6);
      }
    }
  });
});

describe("tour steps and Sponsoring", () => {
  it("adds one Sponsoring step, worded for the workspace role", () => {
    const text = (role: WorkspaceRole) => tourSteps(viewer("student", { sponsoring: role })).find((step) => step.id === "sponsoring");
    expect(text("lead")?.title).toBe("Du leitest Sponsoring");
    expect(text("member")?.title).toBe("Du arbeitest bei Sponsoring mit");
    expect(text("viewer")?.title).toBe("Du kannst Sponsoring ansehen");
    expect(text("viewer")?.picture).toEqual({ kind: "sponsoring", level: "viewer" });
    expect(text("viewer")?.go?.href).toBe("/dashboard/w/sponsoring");
  });

  it("places the Sponsoring step before the closing step, for every class role", () => {
    for (const role of ["admin", "supervisor", "student"] as const) {
      const list = ids(tourSteps(viewer(role, { sponsoring: "member" })));
      expect(list.at(-1)).toBe("where");
      expect(list.at(-2)).toBe("sponsoring");
    }
  });

  it("has no Sponsoring step without a Sponsoring membership", () => {
    expect(ids(tourSteps(viewer("admin")))).not.toContain("sponsoring");
  });

  it("reads the level from permissions", () => {
    expect(sponsoringLevel(viewer("student", { sponsoring: "lead" }).can)).toBe("lead");
    expect(sponsoringLevel(viewer("student", { sponsoring: "member" }).can)).toBe("member");
    expect(sponsoringLevel(viewer("student", { sponsoring: "viewer" }).can)).toBe("viewer");
    expect(sponsoringLevel(viewer("admin").can)).toBeNull();
  });
});

describe("tour content rules", () => {
  const every = (["admin", "supervisor", "student"] as const).flatMap((role) =>
    [undefined, "viewer", "member", "lead"].flatMap((sponsoring) => tourSteps(viewer(role, { sponsoring: sponsoring as WorkspaceRole | undefined })).map((step) => ({ role, step }))));

  it("uses two short sentences per step", () => {
    for (const { role, step } of every) {
      const count = sentences(step.text).length;
      expect(count, `${role}/${step.id}: ${step.text}`).toBeGreaterThanOrEqual(1);
      expect(count, `${role}/${step.id}: ${step.text}`).toBeLessThanOrEqual(2);
      expect(step.text.length, step.id).toBeLessThanOrEqual(190);
    }
  });

  it("speaks to a person with du and never uses jargon or Sie", () => {
    for (const { step } of every) {
      expect(`${step.title} ${step.text}`).not.toMatch(/\b(Sie|Ihnen|Supervisor|Protokoll|Audit|Reconciliation|Storno|Token|Vier-Augen)\b/);
    }
  });

  it("never mentions Bankverbindungen to anyone", () => {
    for (const { step } of every) expect(JSON.stringify(step)).not.toMatch(/Bank/);
  });

  it("points only at pages the person may open", () => {
    const targets: Record<string, Permission> = {
      "/dashboard/receipts": "viewReceipts",
      "/dashboard/transactions": "viewTransparency",
      "/dashboard/goals": "viewGoals",
      "/dashboard/w/sponsoring": "sponsoring:view",
    };
    for (const role of ["admin", "supervisor", "student"] as const) {
      const person = viewer(role, { sponsoring: "viewer" });
      for (const step of tourSteps(person)) {
        const needed = step.go ? targets[step.go.href] : undefined;
        if (needed) expect(person.can(needed), `${role} ${step.go?.href}`).toBe(true);
      }
    }
    expect(tourSteps(viewer("student")).some((step) => step.go?.href === "/dashboard/receipts")).toBe(false);
  });

  it("ends every tour on the help page", () => {
    for (const role of ["admin", "supervisor", "student"] as const) expect(tourSteps(viewer(role)).at(-1)?.go?.href).toBe(HELP_HREF);
  });

  it("gives every step its own id", () => {
    for (const role of ["admin", "supervisor", "student"] as const) {
      const list = ids(tourSteps(viewer(role, { sponsoring: "lead" })));
      expect(new Set(list).size).toBe(list.length);
    }
  });

  it("tells an auditor student the same story as a student", () => {
    expect(ids(tourSteps(viewer("student", { auditor: true })))).toEqual(ids(tourSteps(viewer("student"))));
  });
});

describe("joinGerman", () => {
  it("joins with commas and a final und", () => {
    expect(joinGerman([])).toBe("");
    expect(joinGerman(["A"])).toBe("A");
    expect(joinGerman(["A", "B"])).toBe("A und B");
    expect(joinGerman(["A", "B", "C"])).toBe("A, B und C");
  });
});

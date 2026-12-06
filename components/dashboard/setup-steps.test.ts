import { describe, expect, it } from "vitest";
import { hasPermission, type AppRole } from "@/features/auth/permissions";
import { buildSetupChecklist, progressText, type SetupCounts } from "./setup-steps";

const canAs = (role: AppRole) => (permission: Parameters<typeof hasPermission>[1]) => hasPermission(role, permission);

const NOTHING: SetupCounts = {
  wallets: 0, openingBalance: false, income: 0, receipts: 0, goals: 0, contributionPlans: 0, members: 1,
};
const EVERYTHING: SetupCounts = {
  wallets: 1, openingBalance: false, income: 3, receipts: 2, goals: 1, contributionPlans: 1, members: 12,
};

const ids = (counts: SetupCounts | null, role: AppRole) => buildSetupChecklist(counts, canAs(role)).steps.map((step) => step.id);

describe("Erste Schritte", () => {
  it("lists every step of a brand new class for an admin, in working order, none done", () => {
    const list = buildSetupChecklist(NOTHING, canAs("admin"));
    expect(list.steps.map((step) => step.id)).toEqual(["wallet", "income", "receipt", "goal", "contributions", "invite"]);
    expect(list.doneCount).toBe(0);
    expect(list.complete).toBe(false);
    expect(list.nextId).toBe("wallet");
    expect(progressText(list)).toBe("0 von 6 erledigt");
  });

  it("is complete when everything is done, and then names no next step", () => {
    const list = buildSetupChecklist(EVERYTHING, canAs("admin"));
    expect(list.doneCount).toBe(6);
    expect(list.complete).toBe(true);
    expect(list.nextId).toBeNull();
    expect(progressText(list)).toBe("6 von 6 erledigt");
  });

  it("marks only what is really done and points at the first open step", () => {
    const list = buildSetupChecklist({ ...NOTHING, wallets: 1, income: 2, goals: 1 }, canAs("admin"));
    expect(list.steps.filter((step) => step.done).map((step) => step.id)).toEqual(["wallet", "income", "goal"]);
    expect(list.nextId).toBe("receipt");
    expect(progressText(list)).toBe("3 von 6 erledigt");
  });

  it("takes an opening balance as the start money, and a second member as an invitation", () => {
    const list = buildSetupChecklist({ ...NOTHING, wallets: 1, openingBalance: true, members: 2 }, canAs("admin"));
    const done = (id: string) => list.steps.find((step) => step.id === id)?.done;
    expect(done("income")).toBe(true);
    expect(done("invite")).toBe(true);
    expect(done("receipt")).toBe(false);
  });

  it("gives a supervisor no invite step, because only admins may invite", () => {
    const supervisor = buildSetupChecklist(NOTHING, canAs("supervisor"));
    expect(supervisor.steps.map((step) => step.id)).toEqual(["wallet", "income", "receipt", "goal", "contributions"]);
    expect(buildSetupChecklist(EVERYTHING, canAs("supervisor")).complete).toBe(true);
  });

  it("gives a student nothing, not even when the counts are there", () => {
    const list = buildSetupChecklist(EVERYTHING, canAs("student"));
    expect(list.steps).toEqual([]);
    expect(list.total).toBe(0);
    expect(list.complete).toBe(false);
    expect(ids(NOTHING, "student")).toEqual([]);
  });

  it("shows no list without counts", () => {
    expect(buildSetupChecklist(null, canAs("admin")).steps).toEqual([]);
  });

  it("leaves out a step whose count could not be read and never calls the list complete then", () => {
    const list = buildSetupChecklist({ ...EVERYTHING, receipts: null }, canAs("admin"));
    expect(list.steps.map((step) => step.id)).not.toContain("receipt");
    expect(list.total).toBe(5);
    expect(list.doneCount).toBe(5);
    expect(list.complete).toBe(false);
  });

  it("sends each step to the page of its action", () => {
    const hrefs = Object.fromEntries(buildSetupChecklist(NOTHING, canAs("admin")).steps.map((step) => [step.id, step.href]));
    expect(hrefs).toMatchObject({
      wallet: "/dashboard/funds",
      income: "/dashboard/transactions?neu=1",
      receipt: "/dashboard/receipts?neu=1",
      goal: "/dashboard/goals",
      contributions: "/dashboard/contributions",
      invite: "/dashboard/people",
    });
  });

  it("does not ask for a cash count: Zu erledigen already does", () => {
    expect(ids(NOTHING, "admin")).not.toContain("count");
  });

  it("gives every step a short plain reason and an action label, with no formal address", () => {
    for (const step of buildSetupChecklist(NOTHING, canAs("admin")).steps) {
      expect(step.why.length).toBeGreaterThan(10);
      expect(step.why.split(/[.!?]/).filter(Boolean)).toHaveLength(1);
      expect(step.action.length).toBeGreaterThan(3);
      expect(`${step.title} ${step.why}`).not.toMatch(/\bSie\b|\bIhre?\b/);
    }
  });
});

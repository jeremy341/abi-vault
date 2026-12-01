import { describe, expect, it } from "vitest";
import { PERMISSIONS, hasPermission, permissionsOf } from "./permissions";

describe("permissions", () => {
  it("lets students see the public view and nothing that books or manages", () => {
    expect(permissionsOf("student").sort()).toEqual(["viewContributions", "viewGoals", "viewReimbursements", "viewTransparency"]);
  });

  it("keeps period locks, archiving and member management for admins", () => {
    for (const permission of ["lockPeriods", "unlockPeriods", "archiveFinanceRecords", "manageMemberships", "reviewReimbursements"] as const) {
      expect(hasPermission("admin", permission)).toBe(true);
      expect(hasPermission("supervisor", permission)).toBe(false);
      expect(hasPermission("student", permission)).toBe(false);
    }
  });

  it("gives supervisors everything except the admin-only rules", () => {
    const adminOnly = Object.entries(PERMISSIONS).filter(([, roles]) => (roles as readonly string[]).join() === "admin").map(([name]) => name);
    expect(permissionsOf("supervisor").length).toBe(Object.keys(PERMISSIONS).length - adminOnly.length);
  });

  it("gives nothing to a person without a role", () => {
    expect(permissionsOf(null)).toEqual([]);
  });
});

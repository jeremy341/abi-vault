import { describe, expect, it } from "vitest";
import { permissionsForAccess, permissionsOf } from "@/features/auth/permissions";

describe("audit area permissions", () => {
  it("adds only the read-only audit permission for an appointed student", () => {
    const studentPermissions = permissionsOf("student");
    const auditorPermissions = permissionsForAccess("student", true);

    expect(auditorPermissions).toContain("viewAuditArea");
    expect(auditorPermissions.filter((permission) => !studentPermissions.includes(permission))).toEqual([
      "viewAuditArea",
    ]);
  });

  it("does not grant the audit permission to a student without an appointment", () => {
    expect(permissionsForAccess("student", false)).toEqual(permissionsOf("student"));
  });
});

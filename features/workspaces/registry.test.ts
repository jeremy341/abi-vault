import { describe, expect, it } from "vitest";
import { WORKSPACE_PERMISSIONS, isWorkspaceKey, isWorkspaceRole, workspacePermissionsOf } from "./registry";

describe("workspace permissions", () => {
  it("lets a viewer only look", () => {
    expect(workspacePermissionsOf("viewer")).toEqual(["sponsoring:view"]);
  });

  it("lets a member read and write but not archive, manage packages, or manage the team", () => {
    expect(workspacePermissionsOf("member").sort()).toEqual(["sponsoring:edit", "sponsoring:view"]);
  });

  it("reserves sponsoring:manage for the lead", () => {
    expect(workspacePermissionsOf("lead")).toContain("sponsoring:manage");
    expect(workspacePermissionsOf("member")).not.toContain("sponsoring:manage");
    expect(workspacePermissionsOf("viewer")).not.toContain("sponsoring:manage");
  });

  it("gives a lead every sponsoring permission", () => {
    expect(workspacePermissionsOf("lead").sort()).toEqual(Object.keys(WORKSPACE_PERMISSIONS).sort());
  });

  it("recognises only known workspaces and roles", () => {
    expect(isWorkspaceKey("sponsoring")).toBe(true);
    expect(isWorkspaceKey("finance")).toBe(true);
    expect(isWorkspaceKey("abiball")).toBe(false);
    expect(isWorkspaceRole("lead")).toBe(true);
    expect(isWorkspaceRole("admin")).toBe(false);
  });
});

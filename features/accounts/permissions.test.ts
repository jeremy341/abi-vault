import { describe, expect, it } from "vitest";
import { canManageBankData } from "./permissions";

describe("Open Banking permissions", () => {
  it("allows only administrators and supervisors", () => {
    expect(canManageBankData("admin")).toBe(true);
    expect(canManageBankData("supervisor")).toBe(true);
    expect(canManageBankData("student")).toBe(false);
    expect(canManageBankData("unknown")).toBe(false);
  });
});

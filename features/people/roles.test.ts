import { describe, expect, it } from "vitest";
import { CAPABILITIES, canDo, cannotDo, joinWords, nextRoleFor, roleChangeEffect, ROLE_INFO } from "./roles";
import { hasPermission } from "@/features/auth/permissions";

describe("role words", () => {
  it("every claim matches the real permission table", () => {
    for (const role of ["admin", "supervisor", "student"] as const) {
      for (const item of CAPABILITIES) {
        const claimed = canDo(role).includes(item.text);
        expect(claimed).toBe(hasPermission(role, item.permission));
        expect(cannotDo(role).includes(item.text)).toBe(!claimed);
      }
    }
  });

  it("describes the three roles in everyday words", () => {
    expect(ROLE_INFO.admin.label).toBe("Admin");
    expect(ROLE_INFO.supervisor.label).toBe("Finanzteam");
    for (const info of Object.values(ROLE_INFO)) {
      expect(info.summary).not.toMatch(/Supervisor|Administrator|Token|Audit/);
    }
  });

  it("a Finanzteam person cannot manage people or close months", () => {
    expect(cannotDo("supervisor")).toEqual(expect.arrayContaining(["Monate abschließen", "Personen einladen und Zugänge sperren"]));
    expect(canDo("student")).toEqual(["Ziele und Summen ansehen"]);
  });
});

describe("roleChangeEffect", () => {
  it("lists what an Admin loses when becoming Finanzteam", () => {
    const effect = roleChangeEffect("admin", "supervisor");
    expect(effect.gains).toEqual([]);
    expect(effect.loses).toEqual(expect.arrayContaining(["Monate abschließen", "Personen einladen und Zugänge sperren"]));
    expect(effect.loses).not.toContain("Belege prüfen");
  });

  it("lists what a student gains when becoming Admin", () => {
    const effect = roleChangeEffect("student", "admin");
    expect(effect.loses).toEqual([]);
    expect(effect.gains).toContain("Einnahmen und Ausgaben eintragen");
    expect(effect.gains).not.toContain("Ziele und Summen ansehen");
  });
});

describe("helpers", () => {
  it("joins words the German way", () => {
    expect(joinWords([])).toBe("");
    expect(joinWords(["a"])).toBe("a");
    expect(joinWords(["a", "b"])).toBe("a und b");
    expect(joinWords(["a", "b", "c"])).toBe("a, b und c");
  });

  it("offers the same role changes as before", () => {
    expect(nextRoleFor("admin")).toBe("supervisor");
    expect(nextRoleFor("supervisor")).toBe("admin");
    expect(nextRoleFor("student")).toBe("admin");
  });
});

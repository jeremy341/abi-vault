import { describe, expect, it } from "vitest";
import { EMPTY_CLASS_FORM, sameClassForm, type ClassForm } from "./class-form";

const stored: ClassForm = { school: "Gymnasium am Park", graduationYear: "2028", notifications: { receipts: true, payments: false, goals: true } };

describe("sameClassForm", () => {
  it("is true for the same values", () => {
    expect(sameClassForm(stored, { ...stored, notifications: { ...stored.notifications } })).toBe(true);
    expect(sameClassForm(EMPTY_CLASS_FORM, { ...EMPTY_CLASS_FORM })).toBe(true);
  });

  it("ignores spaces around the text", () => {
    expect(sameClassForm(stored, { ...stored, school: "  Gymnasium am Park ", graduationYear: "2028 " })).toBe(true);
  });

  it("notices a changed school, year or switch", () => {
    expect(sameClassForm(stored, { ...stored, school: "Gesamtschule" })).toBe(false);
    expect(sameClassForm(stored, { ...stored, graduationYear: "2029" })).toBe(false);
    for (const key of ["receipts", "payments", "goals"] as const) {
      expect(sameClassForm(stored, { ...stored, notifications: { ...stored.notifications, [key]: !stored.notifications[key] } })).toBe(false);
    }
  });
});

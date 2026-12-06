import { describe, expect, it } from "vitest";
import { EMPTY_CLASS_FORM, notificationsForClassSave, sameClassForm, type ClassForm } from "./class-form";

const stored: ClassForm = { school: "Gymnasium am Park", graduationYear: "2028" };

describe("sameClassForm", () => {
  it("is true for the same values", () => {
    expect(sameClassForm(stored, { ...stored })).toBe(true);
    expect(sameClassForm(EMPTY_CLASS_FORM, { ...EMPTY_CLASS_FORM })).toBe(true);
  });

  it("ignores spaces around the text", () => {
    expect(sameClassForm(stored, { ...stored, school: "  Gymnasium am Park ", graduationYear: "2028 " })).toBe(true);
  });

  it("notices a changed school or year", () => {
    expect(sameClassForm(stored, { ...stored, school: "Gesamtschule" })).toBe(false);
    expect(sameClassForm(stored, { ...stored, graduationYear: "2029" })).toBe(false);
  });
});

describe("notificationsForClassSave", () => {
  it("passes the existing notification preferences through for the settings action", () => {
    const preferences = { receipts: false, payments: false, goals: true };
    expect(notificationsForClassSave(preferences)).toEqual(preferences);
  });

  it("keeps the existing defaults for new settings and missing or invalid values", () => {
    expect(notificationsForClassSave(null)).toEqual({ receipts: true, payments: true, goals: false });
    expect(notificationsForClassSave({ receipts: false, payments: "yes" })).toEqual({
      receipts: false, payments: true, goals: false,
    });
  });
});

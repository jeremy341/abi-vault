import { describe, expect, it } from "vitest";
import { applyQuickFilters, berlinToday, daysAgoText, daysBetween, relativeDayLabel, weekBounds } from "./quick";

describe("weekBounds", () => {
  it("runs Monday to Sunday around today", () => {
    expect(weekBounds("2026-12-03")).toEqual({ from: "2026-11-30", to: "2026-12-06" }); // Thursday
    expect(weekBounds("2026-11-30")).toEqual({ from: "2026-11-30", to: "2026-12-06" }); // Monday
    expect(weekBounds("2026-12-06")).toEqual({ from: "2026-11-30", to: "2026-12-06" }); // Sunday
  });
  it("crosses a year", () => {
    expect(weekBounds("2027-01-01")).toEqual({ from: "2026-12-28", to: "2027-01-03" });
  });
  it("gives empty bounds for nonsense", () => {
    expect(weekBounds("heute")).toEqual({ from: "", to: "" });
  });
});

describe("day helpers", () => {
  it("counts whole days", () => {
    expect(daysBetween("2026-11-01", "2026-12-06")).toBe(35);
    expect(daysBetween("2026-12-06", "2026-12-05")).toBe(-1);
  });
  it("says Heute, Gestern or the date", () => {
    expect(relativeDayLabel("2026-12-06", "2026-12-06")).toBe("Heute");
    expect(relativeDayLabel("2026-12-05", "2026-12-06")).toBe("Gestern");
    expect(relativeDayLabel("2026-12-03", "2026-12-06")).toContain("3. Dezember 2026");
  });
  it("words how long ago a day was", () => {
    expect(daysAgoText("2026-12-06", "2026-12-06")).toBe("heute");
    expect(daysAgoText("2026-12-05", "2026-12-06")).toBe("gestern");
    expect(daysAgoText("2026-11-26", "2026-12-06")).toBe("vor 10 Tagen");
  });
  it("reads the Berlin day, not the UTC day", () => {
    expect(berlinToday(new Date("2026-12-05T23:30:00Z"))).toBe("2026-12-06");
  });
});

describe("applyQuickFilters", () => {
  const rows = [
    { id: "a", date: "2026-12-03T10:00:00Z", person: "Anna", findings: ["ohne-beleg"] },
    { id: "b", date: "2026-11-20T10:00:00Z", person: "Ben", findings: ["ohne-beleg", "geaendert"] },
    { id: "c", date: "2026-12-02T10:00:00Z", person: "Anna", findings: [] },
  ];
  const context = { today: "2026-12-03", viewer: "Anna" };
  const ids = (active: string[], ctx: { today: string; viewer?: string } = context) => applyQuickFilters(rows, active, ctx).map((row) => row.id);

  it("returns everything without a chosen chip", () => {
    expect(ids([])).toEqual(["a", "b", "c"]);
  });
  it("filters by this week, by person and by a named check", () => {
    expect(ids(["week"])).toEqual(["a", "c"]);
    expect(ids(["mine"])).toEqual(["a", "c"]);
    expect(ids(["ohne-beleg"])).toEqual(["a", "b"]);
  });
  it("combines chips with 'and'", () => {
    expect(ids(["week", "ohne-beleg"])).toEqual(["a"]);
    expect(ids(["ohne-beleg", "geaendert"])).toEqual(["b"]);
  });
  it("shows nothing for 'Nur ich' when the name is unknown", () => {
    expect(ids(["mine"], { today: "2026-12-03" })).toEqual([]);
  });
});

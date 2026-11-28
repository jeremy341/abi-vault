import { describe, expect, it } from "vitest";
import { addDays, addMonths, dateFieldText, formatGermanDate, monthGrid, parseGermanDate, parseIso, todayIso } from "./calendar";

describe("calendar", () => {
  it("starts every month on a Monday and always has six weeks", () => {
    const november = monthGrid(2026, 10);
    expect(november).toHaveLength(6);
    expect(november[0][0]).toEqual({ iso: "2026-10-26", day: 26, inMonth: false });
    expect(november[0][6]).toEqual({ iso: "2026-11-01", day: 1, inMonth: true });
    /* A month that begins on a Monday has no days from the month before. */
    expect(monthGrid(2027, 1)[0][0]).toEqual({ iso: "2027-02-01", day: 1, inMonth: true });
  });

  it("reads typed German dates and rejects days that do not exist", () => {
    expect(parseGermanDate("5.3.2027")).toBe("2027-03-05");
    expect(parseGermanDate("05.03.27")).toBe("2027-03-05");
    expect(parseGermanDate("05032027")).toBe("2027-03-05");
    expect(parseGermanDate("29.02.2028")).toBe("2028-02-29");
    expect(parseGermanDate("29.02.2027")).toBeNull();
    expect(parseGermanDate("2027-03-05")).toBeNull();
    expect(parseGermanDate("5.3.")).toBeNull();
  });

  it("keeps typed text only while it still matches the chosen date", () => {
    expect(dateFieldText("3.3.", "", undefined)).toBe("3.3.");
    expect(dateFieldText("31.02.2027", "")).toBe("31.02.2027");
    expect(dateFieldText("3.3.2027", "2027-03-03")).toBe("3.3.2027");
    /* A quick-pick button or a reset changes the value from outside. */
    expect(dateFieldText("31.02.2027", "2027-05-26")).toBe("26.05.2027");
    expect(dateFieldText("3.3.2027", "")).toBe("");
    /* A typed date outside the limits is not accepted, and is still shown. */
    expect(dateFieldText("1.1.2027", "", "2027-02-01")).toBe("1.1.2027");
  });

  it("formats and validates ISO days", () => {
    expect(formatGermanDate("2027-03-05")).toBe("05.03.2027");
    expect(formatGermanDate("")).toBe("");
    expect(parseIso("2027-02-30")).toBeNull();
  });

  it("moves across month and year ends", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addMonths("2027-01-31", 1)).toBe("2027-02-28");
    expect(addMonths("2027-01-15", -1)).toBe("2026-12-15");
    expect(addMonths("2028-02-29", 12)).toBe("2029-02-28");
  });

  it("takes today from the local clock", () => {
    expect(todayIso(new Date(2026, 10, 26, 23, 59))).toBe("2026-11-26");
  });
});

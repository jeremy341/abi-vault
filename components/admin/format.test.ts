import { describe, expect, it } from "vitest";
import { activityLine, activitySentence, relativeDay, restrictionLabel, ROLE_NAMES } from "./format";

/* Wednesday 2026-12-09, noon in Berlin. */
const now = new Date("2026-12-09T11:00:00Z");

describe("activityLine", () => {
  it("says what someone recorded", () => {
    expect(activityLine({ bookings: 1056, receipts: 1, lastActivity: "2026-12-03T12:00:00Z" })).toBe("1.056 Buchungen · 1 Beleg · zuletzt 03.12.2026");
    expect(activityLine({ bookings: 0, receipts: 0, lastActivity: null })).toBe("noch nichts erfasst");
  });
});

describe("restrictionLabel", () => {
  it("names the end of a timed lock", () => {
    expect(restrictionLabel({ kind: "locked", until: "2026-12-10T12:00:00Z" })).toBe("Gesperrt bis 10.12.2026");
    expect(restrictionLabel({ kind: "banned", until: null })).toBe("Dauerhaft gesperrt");
  });
});

describe("relativeDay", () => {
  it("counts Berlin days", () => {
    expect(relativeDay("2026-12-09T05:00:00Z", now)).toBe("heute");
    expect(relativeDay("2026-12-08T23:30:00Z", now)).toBe("heute"); /* 00:30 in Berlin */
    expect(relativeDay("2026-12-08T22:30:00Z", now)).toBe("gestern"); /* 23:30 in Berlin */
    expect(relativeDay("2026-12-08T12:00:00Z", now)).toBe("gestern");
    expect(relativeDay("2026-12-05T12:00:00Z", now)).toBe("vor 4 Tagen");
    expect(relativeDay("2026-12-01T12:00:00Z", now)).toBe("vor einer Woche");
    expect(relativeDay("2026-11-18T12:00:00Z", now)).toBe("vor 3 Wochen");
    expect(relativeDay("2026-08-01T12:00:00Z", now)).toBe("01.08.2026");
  });

  it("does not claim a future time", () => {
    expect(relativeDay("2026-12-20T12:00:00Z", now)).toBe("20.12.2026");
  });
});

describe("activitySentence", () => {
  it("says what and when", () => {
    expect(activitySentence({ bookings: 1056, receipts: 2, cashCounts: 0, lastActivity: "2026-12-08T12:00:00Z" }, now)).toBe("1.056 Buchungen und 2 Belege eingetragen, zuletzt gestern");
    expect(activitySentence({ bookings: 1, receipts: 1, cashCounts: 3, lastActivity: null }, now)).toBe("1 Buchung, 1 Beleg und 3 Kassenstürze eingetragen");
    expect(activitySentence({ bookings: 0, receipts: 0, cashCounts: 0, lastActivity: null }, now)).toBe("Hat noch nichts eingetragen");
  });
});

describe("ROLE_NAMES", () => {
  it("uses the words of the class", () => {
    expect(ROLE_NAMES).toEqual({ admin: "Admin", supervisor: "Finanzteam", student: "Mitglied" });
  });
});

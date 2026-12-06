import { describe, expect, it } from "vitest";
import { activityLine, restrictionLabel } from "./format";

describe("activityLine", () => {
  it("says what someone recorded", () => {
    expect(activityLine({ bookings: 1056, receipts: 1, lastActivity: "2026-12-03T12:00:00Z" })).toBe("1.056 Buchungen · 1 Beleg · zuletzt 03.12.2026");
    expect(activityLine({ bookings: 0, receipts: 0, lastActivity: null })).toBe("noch nichts erfasst");
  });
});

describe("restrictionLabel", () => {
  it("names the end of a timed lock", () => {
    expect(restrictionLabel({ kind: "locked", until: "2026-12-10T12:00:00Z" })).toBe("Gesperrt bis 10.12.2026");
    expect(restrictionLabel({ kind: "banned", until: null })).toBe("Gebannt");
  });
});

import { describe, expect, it } from "vitest";
import { berlinDay } from "./berlin";

describe("berlinDay", () => {
  it("moves to the next day when it is already after midnight in Berlin", () => {
    expect(berlinDay(new Date("2026-12-06T23:30:00Z"))).toBe("2026-12-07");
    expect(berlinDay(new Date("2026-06-30T22:30:00Z"))).toBe("2026-07-01");
  });

  it("stays on the same day before midnight in Berlin", () => {
    expect(berlinDay(new Date("2026-12-06T22:30:00Z"))).toBe("2026-12-06");
    expect(berlinDay(new Date("2026-06-30T21:30:00Z"))).toBe("2026-06-30");
  });
});

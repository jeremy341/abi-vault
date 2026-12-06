import { describe, expect, it } from "vitest";
import { goalDeadlineEvents } from "./calendar";

const goal = (id: string, deadline: string, state = "open") => ({ id, title: `Ziel ${id}`, deadline, targetMinor: 500_000, plan: { state, remainingMinor: 123_456 } });

describe("goalDeadlineEvents", () => {
  it("lists running goals by deadline with what is missing", () => {
    const events = goalDeadlineEvents([goal("b", "2027-06-30"), goal("a", "2027-03-01"), goal("r", "2027-04-01", "reached"), goal("o", "2026-11-01", "overdue")], "2026-12-06");
    expect(events.map((event) => event.uid)).toEqual(["ziel-a@abi-vault", "ziel-b@abi-vault"]);
    expect(events[0].description?.replace(/ /g, " ")).toBe("Es fehlen 1.234,56 € von 5.000,00 € (Stand 06.12.2026).");
    expect(events[0].alarmDaysBefore).toBe(7);
  });
});

import { describe, expect, it } from "vitest";
import { groupByDay, sumMinor } from "./group";

type Entry = { id: string; at: Date; minor: bigint };

const now = new Date(2026, 4, 12, 15, 0);
const entry = (id: string, at: Date, minor: number): Entry => ({
  id,
  at,
  minor: BigInt(minor),
});

describe("groupByDay", () => {
  const entries = [
    entry("a", new Date(2026, 4, 12, 8, 0), -32000),
    entry("b", new Date(2026, 4, 12, 7, 0), 18550),
    entry("c", new Date(2026, 4, 11, 20, 0), -18490),
    entry("d", new Date(2026, 4, 8, 9, 0), 25000),
    entry("e", new Date(2025, 11, 31, 9, 0), -500),
  ];

  const groups = groupByDay(entries, (item) => item.at, now);

  it("keeps first-seen order and splits on calendar days", () => {
    expect(groups.map((group) => group.items.map((item) => item.id))).toEqual([
      ["a", "b"],
      ["c"],
      ["d"],
      ["e"],
    ]);
  });

  it("labels today and yesterday in German", () => {
    expect(groups[0].label).toBe("Heute");
    expect(groups[1].label).toBe("Gestern");
  });

  it("labels other days of this year with weekday, day and month, and older years with the year", () => {
    expect(groups[2].label).toMatch(/8\. Mai/);
    expect(groups[3].label).toMatch(/31\. Dezember 2025/);
  });

  it("gives every group a stable ISO-style key", () => {
    expect(groups.map((group) => group.key)).toEqual([
      "2026-05-12",
      "2026-05-11",
      "2026-05-08",
      "2025-12-31",
    ]);
  });

  it("returns no groups for no items", () => {
    expect(groupByDay([], (item: Entry) => item.at, now)).toEqual([]);
  });
});

describe("sumMinor", () => {
  it("adds minor units exactly", () => {
    const items = [
      entry("a", now, -32000),
      entry("b", now, 18550),
      entry("c", now, 1),
    ];
    expect(sumMinor(items, (item) => item.minor)).toBe(BigInt(-13449));
  });

  it("is zero for an empty list", () => {
    expect(sumMinor([], () => BigInt(1))).toBe(BigInt(0));
  });
});

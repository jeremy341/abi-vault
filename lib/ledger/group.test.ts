import { describe, expect, it } from "vitest";
import { groupByMonth, sumMinor } from "./group";

type Entry = { id: string; at: Date; minor: bigint };

const now = new Date(2026, 4, 12, 15, 0);
const entry = (id: string, at: Date, minor: number): Entry => ({
  id,
  at,
  minor: BigInt(minor),
});

describe("groupByMonth", () => {
  const entries = [
    entry("a", new Date(2026, 4, 12, 8, 0), -32000),
    entry("b", new Date(2026, 4, 1, 0, 0), 18550),
    entry("c", new Date(2026, 3, 30, 23, 59), -18490),
    entry("d", new Date(2025, 4, 8, 9, 0), 25000),
  ];

  const groups = groupByMonth(entries, (item) => item.at);

  it("keeps first-seen order and splits on calendar months", () => {
    expect(groups.map((group) => group.items.map((item) => item.id))).toEqual([
      ["a", "b"],
      ["c"],
      ["d"],
    ]);
  });

  it("labels each group with the German month and year", () => {
    expect(groups.map((group) => group.label)).toEqual(["Mai 2026", "April 2026", "Mai 2025"]);
  });

  it("keeps the same month of two years apart", () => {
    expect(groups.map((group) => group.key)).toEqual(["2026-05", "2026-04", "2025-05"]);
  });

  it("returns no groups for no items", () => {
    expect(groupByMonth([], (item: Entry) => item.at)).toEqual([]);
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

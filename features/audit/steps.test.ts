import { describe, expect, it } from "vitest";
import { compareCash, describeComparison, parseStep, parseTypedAmount, stepQuery } from "./steps";

describe("parseStep", () => {
  it("accepts 1 to 5 and starts at 1 otherwise", () => {
    expect(parseStep("3")).toBe(3);
    expect(parseStep("5")).toBe(5);
    for (const bad of [undefined, "", "0", "6", "-1", "2.5", "abc"]) expect(parseStep(bad)).toBe(1);
  });
});

describe("parseTypedAmount", () => {
  it("reads German and plain amounts", () => {
    expect(parseTypedAmount("125,50")).toBe(BigInt(12550));
    expect(parseTypedAmount("1.234,56")).toBe(BigInt(123456));
    expect(parseTypedAmount("10")).toBe(BigInt(1000));
    expect(parseTypedAmount("0,5")).toBe(BigInt(50));
  });
  it("returns null for empty or unusable text", () => {
    for (const bad of ["", "  ", "abc", "-5", "1,234", undefined, null]) expect(parseTypedAmount(bad)).toBeNull();
  });
});

describe("compareCash", () => {
  it("needs both amounts", () => {
    expect(compareCash("10", "")).toEqual({ kind: "incomplete" });
    expect(compareCash("", "10")).toEqual({ kind: "incomplete" });
  });
  it("takes counted minus book, like the database", () => {
    expect(compareCash("100", "100,00")).toEqual({ kind: "match", differenceMinor: BigInt(0) });
    expect(compareCash("102,50", "100")).toEqual({ kind: "more", differenceMinor: BigInt(250) });
    expect(compareCash("97,50", "100")).toEqual({ kind: "less", differenceMinor: BigInt(-250) });
  });
});

describe("describeComparison", () => {
  it("says it in words", () => {
    expect(describeComparison(compareCash("100", "100"))).toContain("stimmt genau");
    expect(describeComparison(compareCash("102,50", "100"))).toContain("2,50");
    expect(describeComparison(compareCash("102,50", "100"))).toContain("mehr");
    expect(describeComparison(compareCash("97,50", "100"))).toContain("fehlen 2,50");
    expect(describeComparison({ kind: "incomplete" })).toContain("beide Beträge");
  });
});

describe("stepQuery", () => {
  it("keeps the step and the typed amounts", () => {
    expect(stepQuery({ step: 2, counted: "12,5", book: "13" })).toBe("schritt=2&gezaehlt=12%2C5&buchbestand=13");
    expect(stepQuery({ step: 1 })).toBe("schritt=1");
  });
});

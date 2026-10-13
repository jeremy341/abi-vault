import { describe, expect, it } from "vitest";
import { formatEuro, interpolateMinor, splitAmount } from "./format";

const NBSP = " ";
const MINUS = "−";

describe("formatEuro", () => {
  it("formats minor units with German grouping and a non-breaking euro sign", () => {
    expect(formatEuro(BigInt(139550))).toBe(`1.395,50${NBSP}€`);
    expect(formatEuro(BigInt(123456789))).toBe(`1.234.567,89${NBSP}€`);
  });

  it("uses the typographic minus for negative amounts", () => {
    expect(formatEuro(BigInt(-110760))).toBe(`${MINUS}1.107,60${NBSP}€`);
    expect(formatEuro(BigInt(-5))).toBe(`${MINUS}0,05${NBSP}€`);
  });

  it("never signs zero", () => {
    expect(formatEuro(BigInt(0))).toBe(`0,00${NBSP}€`);
    expect(formatEuro(BigInt(0), { sign: "always" })).toBe(`0,00${NBSP}€`);
  });

  it("can force a plus sign on income", () => {
    expect(formatEuro(BigInt(18550), { sign: "always" })).toBe(`+185,50${NBSP}€`);
    expect(formatEuro(BigInt(-18550), { sign: "always" })).toBe(`${MINUS}185,50${NBSP}€`);
  });

  it("can hide the sign and the currency symbol", () => {
    expect(formatEuro(BigInt(-7500), { sign: "never" })).toBe(`75,00${NBSP}€`);
    expect(formatEuro(BigInt(139550), { symbol: false })).toBe("1.395,50");
  });

  it("accepts numbers and numeric strings in minor units", () => {
    expect(formatEuro(1250)).toBe(`12,50${NBSP}€`);
    expect(formatEuro("-7500")).toBe(`${MINUS}75,00${NBSP}€`);
  });
});

describe("splitAmount", () => {
  it("separates sign, whole part and cents so cents can be styled quietly", () => {
    expect(splitAmount(BigInt(-110760))).toEqual({
      sign: MINUS,
      whole: "1.107",
      fraction: "60",
    });
    expect(splitAmount(BigInt(5))).toEqual({
      sign: "",
      whole: "0",
      fraction: "05",
    });
    expect(splitAmount(BigInt(5000), { sign: "always" }).sign).toBe("+");
  });
});

describe("interpolateMinor", () => {
  it("returns the endpoints exactly and an integer in between", () => {
    expect(interpolateMinor(BigInt(0), BigInt(10000), 0)).toBe(BigInt(0));
    expect(interpolateMinor(BigInt(0), BigInt(10000), 1)).toBe(BigInt(10000));
    expect(interpolateMinor(BigInt(0), BigInt(10000), 0.5)).toBe(BigInt(5000));
  });

  it("works downwards and across zero", () => {
    expect(interpolateMinor(BigInt(10000), BigInt(-10000), 0.5)).toBe(BigInt(0));
  });

  it("clamps progress outside 0..1", () => {
    expect(interpolateMinor(BigInt(100), BigInt(200), -1)).toBe(BigInt(100));
    expect(interpolateMinor(BigInt(100), BigInt(200), 2)).toBe(BigInt(200));
  });
});

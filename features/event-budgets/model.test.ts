import { describe, expect, it } from "vitest";
import { commandSchema, totals } from "./model";

const newLine = (planned: string) => commandSchema.safeParse({ type: "line", label: "Saal", planned, committed: "0", previous: null });
describe("event budget", () => {
  it("accepts precise plan cents and zero commitments", () => {
    expect(newLine("1.234,56").data).toMatchObject({ planned: "123456", committed: "0" });
    expect(newLine("0").success).toBe(true);
    expect(newLine("12.34").data).toMatchObject({ planned: "1234" });
  });
  it.each(["2.5,00", "-3", "12,345", "", "1000000000", "1e2"])("rejects malformed or out-of-range amount: %s", (amount) => {
    expect(newLine(amount).success).toBe(false);
  });
  it("does not add overlapping order commitments to actual spend and keeps exact ledger cents", () => {
    expect(totals([{ planned: "300", committed: "290", actual: "9007199254740993" }, { planned: "0", committed: "0", actual: "7" }]))
      .toEqual({ planned: BigInt(300), committed: BigInt(290), actual: BigInt("9007199254741000") });
  });
});

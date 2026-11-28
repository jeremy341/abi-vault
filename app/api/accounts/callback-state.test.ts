import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { isValidConsentState } from "./callback-state";

function digest(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

describe("consent callback state", () => {
  it("requires both the stored state and nonce to match", () => {
    const state = "A".repeat(43);
    const nonce = "B".repeat(43);
    expect(isValidConsentState(`${state}.${nonce}`, digest(`${state}.${nonce}`), digest(nonce))).toBe(true);
    expect(isValidConsentState(`${state}.${"C".repeat(43)}`, digest(`${state}.${nonce}`), digest(nonce))).toBe(false);
    expect(isValidConsentState(`${state}.${nonce}`, digest("other-state"), digest(nonce))).toBe(false);
  });

  it("rejects malformed state and nonce values", () => {
    expect(isValidConsentState("", digest(""), digest(""))).toBe(false);
    expect(isValidConsentState("only-one-part", digest("only-one-part"), digest("only-one-part"))).toBe(false);
    expect(isValidConsentState("x.y.extra", digest("x.y.extra"), digest("y.extra"))).toBe(false);
  });
});

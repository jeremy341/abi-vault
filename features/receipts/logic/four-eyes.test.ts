import { describe, expect, it } from "vitest";
import { needsOtherReviewer } from "./four-eyes";

const base = {
  fourEyes: true,
  currentUserId: "member-a",
  uploadedById: "member-b",
  transactionCreatedById: "member-c",
  hasSecondReviewer: true,
};

describe("four-eyes approval decision", () => {
  it("blocks the uploader when another reviewer is eligible", () => {
    expect(needsOtherReviewer({ ...base, uploadedById: "member-a" })).toBe(true);
  });

  it("blocks the transaction creator when another reviewer is eligible", () => {
    expect(needsOtherReviewer({ ...base, transactionCreatedById: "member-a" })).toBe(true);
  });

  it("allows the uploader to approve when no second reviewer is eligible", () => {
    expect(needsOtherReviewer({ ...base, uploadedById: "member-a", hasSecondReviewer: false })).toBe(false);
  });

  it("allows another reviewer to approve someone else's receipt", () => {
    expect(needsOtherReviewer(base)).toBe(false);
  });

  it("does not apply the restriction when four-eyes control is off", () => {
    expect(needsOtherReviewer({ ...base, uploadedById: "member-a", fourEyes: false })).toBe(false);
  });
});

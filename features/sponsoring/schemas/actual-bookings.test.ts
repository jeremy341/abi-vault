import { expect, it } from "vitest";
import { readSponsorBookings } from "./actual-bookings";

const company = "2fd2420d-868a-4a81-b0e6-0d982df1f5a1";
const link = "84a0ce52-b826-42a3-890a-ab90df0f7880";
const effective = "54de37e3-7412-4131-9ae5-eac49083fb33";

it("returns only an existing-link flag if the SQL gate denies access, or if the read failed", () => {
  for (const result of [readSponsorBookings(null,false), readSponsorBookings(null,true), readSponsorBookings([{}],false)]) {
    expect(result.forCompany(company, link)).toEqual({ state: "linked" });
    expect(result.forCompany(company, null)).toBeNull();
    expect(result.access).not.toBe("ready");
  }
});

it("preserves integer cents and the effective authorized transaction, never stale metadata for another link", () => {
  const result = readSponsorBookings([{ company_id: company, link_id: link, transaction_id: effective, amount_minor: "45000" }], false);
  expect(result.forCompany(company, link)).toEqual({ state: "booked", transactionId: effective, amountMinor: "45000" });
  expect(result.forCompany(company, effective)).toEqual({ state: "inactive" });
});

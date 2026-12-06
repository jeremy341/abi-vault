import { describe, expect, it } from "vitest";
import { initialFilter, visibleRequests } from "./list";
import type { ReimbursementRequest } from "./types";

const request = (id: string, status: ReimbursementRequest["status"], submittedAt: string) => ({ id, status, submittedAt }) as ReimbursementRequest;
const requests = [request("new", "pending", "2026-12-03"), request("done", "completed", "2026-12-02"), request("old", "pending", "2026-11-01")];
const ids = (list: ReimbursementRequest[]) => list.map((item) => item.id);

describe("reimbursement list", () => {
  it("starts a reviewer on the open requests only while there are any", () => {
    expect(initialFilter(requests, true)).toBe("pending");
    expect(initialFilter(requests, false)).toBe("all");
    expect(initialFilter([requests[1]], true)).toBe("all");
  });

  it("orders the reviewer's open requests from the longest waiting and leaves the others alone", () => {
    expect(ids(visibleRequests(requests, "pending", true))).toEqual(["old", "new"]);
    expect(ids(visibleRequests(requests, "pending", false))).toEqual(["new", "old"]);
    expect(ids(visibleRequests(requests, "all", true))).toEqual(["new", "done", "old"]);
    expect(ids(requests)).toEqual(["new", "done", "old"]);
  });
});

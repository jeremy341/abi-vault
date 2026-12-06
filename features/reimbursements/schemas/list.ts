import type { ReimbursementRequest } from "./types";

export type ReimbursementFilter = "all" | ReimbursementRequest["status"];

/** A reviewer with open requests starts on them; everyone else sees everything. */
export function initialFilter(requests: readonly ReimbursementRequest[], canReview: boolean): ReimbursementFilter {
  return canReview && requests.some((request) => request.status === "pending") ? "pending" : "all";
}

/** Requests arrive newest first. A reviewer works through open ones from the longest waiting. */
export function visibleRequests(requests: readonly ReimbursementRequest[], filter: ReimbursementFilter, canReview: boolean) {
  const matching = filter === "all" ? [...requests] : requests.filter((request) => request.status === filter);
  return canReview && filter === "pending" ? matching.sort((a, b) => a.submittedAt.localeCompare(b.submittedAt)) : matching;
}

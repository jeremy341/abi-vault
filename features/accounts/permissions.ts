const BANK_DATA_ROLES = ["admin", "supervisor"] as const;

/** Bank data is committee-only. Students never get access, at any layer. */
export function canManageBankData(role: unknown): boolean {
  return typeof role === "string" && (BANK_DATA_ROLES as readonly string[]).includes(role);
}

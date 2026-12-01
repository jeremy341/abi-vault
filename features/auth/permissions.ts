import type { WorkspacePermission } from "@/features/workspaces/registry";

/* Plain data, safe for the server and the browser. The database enforces the same rules;
   this table decides what a screen offers and what an action may do before it asks the database. */

export const APP_ROLES = ["admin", "supervisor", "student"] as const;
export type AppRole = (typeof APP_ROLES)[number];

const COMMITTEE = ["admin", "supervisor"] as const;
const EVERYONE = ["admin", "supervisor", "student"] as const;

export const PERMISSIONS = {
  /* What students may see: public booking titles, goals and totals. */
  viewTransparency: EVERYONE,
  viewGoals: EVERYONE,
  viewOperationalTransactions: COMMITTEE,
  viewReceipts: COMMITTEE,
  viewMembers: COMMITTEE,
  viewSettings: COMMITTEE,
  uploadReceipts: COMMITTEE,
  reviewReceipts: COMMITTEE,
  createTransactions: COMMITTEE,
  editOpenTransactions: COMMITTEE,
  softDeleteOpenTransactions: COMMITTEE,
  archiveFinanceRecords: ["admin"],
  lockPeriods: ["admin"],
  unlockPeriods: ["admin"],
  manageGoals: COMMITTEE,
  manageWallets: COMMITTEE,
  manageMemberships: ["admin"],
  viewAuditLogs: COMMITTEE,
  exportData: COMMITTEE,
  /* Everyone sees their own contribution; only the committee sees and edits everyone's. */
  viewContributions: EVERYONE,
  manageContributions: COMMITTEE,
  viewReimbursements: EVERYONE,
  reviewReimbursements: ["admin"],
  /* Finance controls: four-eyes rule, receipt threshold, cash count confirmation. */
  manageFinanceControls: ["admin"],
  /* Read-only inspection area. Admins always; a student appointed as auditor gains it through access.ts. */
  viewAuditArea: ["admin"],
  manageAuditors: ["admin"],
} as const satisfies Record<string, readonly AppRole[]>;

export type FinancePermission = keyof typeof PERMISSIONS;
/** Finance rules come from the class role; the others from the role inside one workspace. */
export type Permission = FinancePermission | WorkspacePermission;

export const PERMISSION_NAMES = Object.keys(PERMISSIONS) as FinancePermission[];

export function hasPermission(role: AppRole, permission: FinancePermission) {
  return (PERMISSIONS[permission] as readonly AppRole[]).includes(role);
}

export function permissionsOf(role: AppRole | null): FinancePermission[] {
  return role ? PERMISSION_NAMES.filter((permission) => hasPermission(role, permission)) : [];
}

/** A current student auditor gains read-only audit access while retaining every student permission. */
export function permissionsForAccess(role: AppRole | null, isAuditor: boolean): FinancePermission[] {
  const permissions = permissionsOf(role);
  if (role === "student" && isAuditor) permissions.push("viewAuditArea");
  return permissions;
}

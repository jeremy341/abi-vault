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
} as const satisfies Record<string, readonly AppRole[]>;

export type Permission = keyof typeof PERMISSIONS;

export const PERMISSION_NAMES = Object.keys(PERMISSIONS) as Permission[];

export function hasPermission(role: AppRole, permission: Permission) {
  return (PERMISSIONS[permission] as readonly AppRole[]).includes(role);
}

export function permissionsOf(role: AppRole | null): Permission[] {
  return role ? PERMISSION_NAMES.filter((permission) => hasPermission(role, permission)) : [];
}

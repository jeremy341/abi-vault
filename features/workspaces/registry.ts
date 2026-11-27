/* Plain data, safe for the server and the browser.
   Finanzen is governed by the class role (features/auth/permissions.ts).
   Every other workspace is governed by a workspace role, defined here. */

export const WORKSPACE_ROLES = ["lead", "member", "viewer"] as const;
export type WorkspaceRole = (typeof WORKSPACE_ROLES)[number];

export const WORKSPACE_ROLE_LABELS: Record<WorkspaceRole, { name: string; detail: string }> = {
  lead: { name: "Leitung", detail: "Alles, auch archivieren und das Team verwalten" },
  member: { name: "Mitglied", detail: "Einträge lesen, anlegen und ändern" },
  viewer: { name: "Lesezugriff", detail: "Nur ansehen" },
};

export const WORKSPACE_KEYS = ["finance", "sponsoring"] as const;
export type WorkspaceKey = (typeof WORKSPACE_KEYS)[number];

export const WORKSPACE_NAMES: Record<WorkspaceKey, string> = {
  finance: "Finanzen",
  sponsoring: "Sponsoring",
};

export const WORKSPACE_PERMISSIONS = {
  "sponsoring:view": ["lead", "member", "viewer"],
  "sponsoring:edit": ["lead", "member"],
  "sponsoring:archive": ["lead"],
  /** Goal and packages: what the committee promises sponsors. */
  "sponsoring:manage": ["lead"],
  "sponsoring:team": ["lead"],
} as const satisfies Record<string, readonly WorkspaceRole[]>;

export type WorkspacePermission = keyof typeof WORKSPACE_PERMISSIONS;

export function workspacePermissionsOf(role: WorkspaceRole): WorkspacePermission[] {
  return (Object.keys(WORKSPACE_PERMISSIONS) as WorkspacePermission[]).filter((permission) =>
    (WORKSPACE_PERMISSIONS[permission] as readonly WorkspaceRole[]).includes(role),
  );
}

export function isWorkspaceKey(value: string): value is WorkspaceKey {
  return (WORKSPACE_KEYS as readonly string[]).includes(value);
}

export function isWorkspaceRole(value: string): value is WorkspaceRole {
  return (WORKSPACE_ROLES as readonly string[]).includes(value);
}

/** One workspace the signed-in person may enter. For Finanzen the role is the class role. */
export type WorkspaceAccess = { key: WorkspaceKey; name: string; role: string };

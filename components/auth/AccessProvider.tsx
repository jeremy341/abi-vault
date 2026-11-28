"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import type { AppRole, Permission } from "@/features/auth/permissions";
import type { WorkspaceAccess } from "@/features/workspaces/registry";

type AccessValue = { role: AppRole | null; isAuditor: boolean; workspaces: WorkspaceAccess[]; can: (permission: Permission) => boolean };

const AccessContext = createContext<AccessValue>({ role: null, isAuditor: false, workspaces: [], can: () => false });

/** Tells every screen what the signed-in person may do, so it offers only that. The server still decides. */
export function AccessProvider({ role, permissions, workspaces, children }: { role: AppRole | null; permissions: Permission[]; workspaces: WorkspaceAccess[]; children: ReactNode }) {
  const value = useMemo<AccessValue>(() => {
    const allowed = new Set(permissions);
    return { role, isAuditor: role === "student" && allowed.has("viewAuditArea"), workspaces, can: (permission) => allowed.has(permission) };
  }, [role, permissions, workspaces]);
  return <AccessContext.Provider value={value}>{children}</AccessContext.Provider>;
}

export function useAccess() {
  return useContext(AccessContext);
}

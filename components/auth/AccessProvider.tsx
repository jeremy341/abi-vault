"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import type { AppRole, Permission } from "@/features/auth/permissions";

type AccessValue = { role: AppRole | null; can: (permission: Permission) => boolean };

const AccessContext = createContext<AccessValue>({ role: null, can: () => false });

/** Tells every screen what the signed-in person may do, so it offers only that. The server still decides. */
export function AccessProvider({ role, permissions, children }: { role: AppRole | null; permissions: Permission[]; children: ReactNode }) {
  const value = useMemo<AccessValue>(() => {
    const allowed = new Set(permissions);
    return { role, can: (permission) => allowed.has(permission) };
  }, [role, permissions]);
  return <AccessContext.Provider value={value}>{children}</AccessContext.Provider>;
}

export function useAccess() {
  return useContext(AccessContext);
}

"use client";

import { useEffect, useMemo, useState } from "react";
import { getSetupProgress, type SetupProgressResult } from "@/features/finance/actions/setup";
import { buildSetupChecklist, type SetupChecklist } from "./setup-steps";
import type { FinancePermission } from "@/features/auth/permissions";

/**
 * The checklist for the overview. The server render brings the first answer; while the
 * checklist is still wanted, the browser asks once more after mount, so a register or goal
 * made a moment ago ticks its step off. Nothing is asked for students or a hidden checklist.
 */
export function useSetupChecklist({ initial, enabled, wanted, can }: {
  initial: SetupProgressResult | undefined;
  enabled: boolean;
  /** False once the checklist is hidden on this device. */
  wanted: boolean;
  can: (permission: FinancePermission) => boolean;
}): SetupChecklist {
  const [fetched, setFetched] = useState<SetupProgressResult | null>(null);
  useEffect(() => {
    if (!enabled || !wanted) return;
    let active = true;
    getSetupProgress()
      .then((result) => { if (active) setFetched(result); })
      .catch(() => { /* The server answer, if any, stays. */ });
    return () => { active = false; };
  }, [enabled, wanted]);
  const result = fetched ?? initial;
  return useMemo(() => buildSetupChecklist(enabled && result?.ok ? result.counts : null, can), [enabled, result, can]);
}

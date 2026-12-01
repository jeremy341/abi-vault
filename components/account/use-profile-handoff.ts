"use client";

import { useRef } from "react";

/** Run Clerk's opener only after the previous overlay and its focus manager have
 * unmounted. Focus the persistent control, not the disappearing menu item:
 * this gives the native dialog a meaningful place to return on dismissal. */
export function useProfileHandoff() {
  const trigger = useRef<HTMLButtonElement>(null);
  const pending = useRef<(() => void) | null>(null);

  function queueProfile(openProfile: () => void) {
    pending.current = openProfile;
  }

  function afterOpenChange(open: boolean) {
    if (open || !pending.current) return;
    const show = pending.current;
    pending.current = null;
    requestAnimationFrame(() => {
      if (!trigger.current?.isConnected) return;
      trigger.current.focus({ preventScroll: true });
      show();
    });
  }

  return { trigger, queueProfile, afterOpenChange };
}

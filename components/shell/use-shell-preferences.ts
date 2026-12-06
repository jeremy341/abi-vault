"use client";

import { useLayoutEffect, useSyncExternalStore } from "react";
import { startMoneyMask } from "./money-mask";
import { readPrivacy, readSidebar, subscribePreferences, watchPreferences, type SidebarState } from "./preferences";

export function useShellPreferences() {
  useLayoutEffect(() => watchPreferences(), []);
  const sidebar = useSyncExternalStore<SidebarState>(subscribePreferences, readSidebar, () => "expanded");
  const privacy = useSyncExternalStore(subscribePreferences, readPrivacy, () => false);
  useLayoutEffect(() => (privacy ? startMoneyMask(document) : undefined), [privacy]);
  return { sidebar, privacy };
}

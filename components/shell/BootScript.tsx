"use client";

import { useSyncExternalStore } from "react";
import { BOOT_SCRIPT } from "./preferences";

const subscribe = () => () => {};

/* Only server HTML can run a script before first paint; React never runs one it creates
   in the browser, so there the shell's own layout effect does the same work. */
export function BootScript() {
  const fromServer = useSyncExternalStore(subscribe, () => false, () => true);
  return fromServer ? <script dangerouslySetInnerHTML={{ __html: BOOT_SCRIPT }} /> : null;
}

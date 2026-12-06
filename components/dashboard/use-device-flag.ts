"use client";

import { useSyncExternalStore } from "react";
import type { DeviceFlag } from "./device-flag";

/** True while the block is hidden. The server and the first browser render say "hidden". */
export function useDeviceFlag(flag: DeviceFlag) {
  return useSyncExternalStore(flag.subscribe, flag.read, () => flag.serverValue);
}

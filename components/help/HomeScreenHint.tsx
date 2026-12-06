"use client";

import { useSyncExternalStore } from "react";
import { createDeviceFlag } from "@/components/dashboard/device-flag";
import { useDeviceFlag } from "@/components/dashboard/use-device-flag";
import { Button } from "@/components/kit";
import { canShowHomeScreenHint } from "./home-screen";

const dismissed = createDeviceFlag("abi-vault:home-screen-hint-hidden");
const standaloneQuery = "(display-mode: standalone)";

function subscribeToDisplayMode(onChange: () => void) {
  const media = window.matchMedia(standaloneQuery);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

function readEligibility() {
  return canShowHomeScreenHint(navigator, window.matchMedia(standaloneQuery).matches);
}

export function HomeScreenHint({ topicButtonId }: { topicButtonId: string }) {
  const eligible = useSyncExternalStore(subscribeToDisplayMode, readEligibility, () => false);
  const hidden = useDeviceFlag(dismissed);
  if (!eligible || hidden) return null;

  function dismiss() {
    document.getElementById(topicButtonId)?.focus();
    dismissed.set(true);
  }

  return (
    <div className="home-screen-hint">
      <strong>App auf den Home-Bildschirm legen</strong>
      <Button type="button" variant="ghost" size="sm" onClick={dismiss}>Ausblenden</Button>
    </div>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { RotateCw } from "lucide-react";
import { useState, useTransition } from "react";
import { Button } from "@/components/kit";

/**
 * Asks the server again. A timed lock ends on its own, but an open page does not notice.
 * If access is back, the app replaces this screen; if not, the line below says so.
 */
export function RecheckAccess() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [checkedAt, setCheckedAt] = useState<string | null>(null);

  function recheck() {
    startTransition(() => {
      router.refresh();
      setCheckedAt(new Date().toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" }));
    });
  }

  return (
    <>
      <Button variant="primary" size="lg" onClick={recheck} disabled={pending}>
        <RotateCw aria-hidden="true" />
        {pending ? "Zugang wird geprüft …" : "Zugang erneut prüfen"}
      </Button>
      <p className="locked-checked" role="status">
        {checkedAt && !pending ? `Dein Zugang war um ${checkedAt} Uhr noch gesperrt.` : ""}
      </p>
    </>
  );
}

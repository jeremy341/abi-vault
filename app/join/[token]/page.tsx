"use client";

import { useAuth, useOrganizationList } from "@clerk/nextjs";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { acceptRoleInviteLink } from "@/features/people/actions/invite-links";

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[var(--ui-border-focus)]";

export default function JoinPage({ params }: { params: Promise<{ token: string }> }) {
  const router = useRouter();
  const { isLoaded, isSignedIn } = useAuth();
  const { setActive } = useOrganizationList();
  const [token, setToken] = useState("");
  const [message, setMessage] = useState("Einladungslink wird geprüft …");

  useEffect(() => {
    let active = true;
    params
      .then(({ token: inviteToken }) => {
        if (active) setToken(inviteToken);
      })
      .catch(() => {
        if (active) setMessage("Der Einladungslink konnte nicht geladen werden.");
      });
    return () => {
      active = false;
    };
  }, [params]);

  useEffect(() => {
    if (!token || !isLoaded || !isSignedIn || !setActive) return;
    let active = true;
    acceptRoleInviteLink(token)
      .then(async (result) => {
        if (!active) return;
        if (!result.ok) {
          setMessage(
            result.error === "LINK_EXPIRED" || result.error === "LINK_ALREADY_USED"
              ? "Dieser Einladungslink ist nicht mehr gültig."
              : "Der Einladungslink konnte nicht angenommen werden.",
          );
          return;
        }
        try {
          await setActive({ organization: result.organizationId });
          router.replace("/dashboard");
        } catch {
          if (active) setMessage("Der Arbeitsbereich konnte nicht aktiviert werden.");
        }
      })
      .catch(() => {
        if (active) setMessage("Der Einladungslink konnte nicht angenommen werden.");
      });
    return () => {
      active = false;
    };
  }, [isLoaded, isSignedIn, router, setActive, token]);

  if (!isLoaded || !token) {
    return (
      <main
        role="status"
        className="flex min-h-[100dvh] items-center justify-center p-6 text-sm text-[var(--auth-muted)]"
      >
        Einladung wird geladen …
      </main>
    );
  }

  if (!isSignedIn) {
    return (
      <main className="soft-grid flex min-h-[100dvh] items-center justify-center overflow-y-auto p-5 text-[var(--ui-ink)] sm:p-8">
        <div className="w-full max-w-md">
          <div className="rounded-[8px] bg-[var(--ui-surface)] p-6 text-center shadow-[0_0_0_1px_var(--ui-border),0_1px_2px_rgb(0_0_0/0.04)]">
            <h1 className="text-lg font-semibold tracking-[-0.02em]">Arbeitsbereich beitreten</h1>
            <p className="mt-2 text-sm leading-5 text-[var(--auth-muted)]">
              Erstelle ein Konto bei Clerk, um diesem Arbeitsbereich beizutreten. Deine Rolle wird automatisch aus diesem Link übernommen.
            </p>
            <Link
              href={`/sign-up?redirect_url=${encodeURIComponent(`/join/${token}`)}`}
              className={`mt-5 inline-flex min-h-11 items-center justify-center rounded-[6px] bg-[var(--ui-ink)] px-5 text-sm font-medium text-[var(--ui-canvas)] ${focusRing}`}
            >
              Konto mit Clerk erstellen
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main
      role="status"
      className="flex min-h-[100dvh] items-center justify-center p-6 text-sm text-[var(--auth-muted)]"
    >
      {message}
    </main>
  );
}

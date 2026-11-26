"use client";

import { useAuth, useOrganizationList } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { acceptRoleInviteLink } from "@/features/people/actions/invite-links";
import EntryBar from "@/components/EntryBar";
import { ButtonLink } from "@/components/kit";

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
            result.error === "ACCESS_BLOCKED"
              ? "Dein Zugang zu diesem Arbeitsbereich ist gesperrt. Wende dich an einen Administrator."
              : result.error === "LINK_EXPIRED" || result.error === "LINK_ALREADY_USED"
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
      <div className="entry">
        <EntryBar />
        <main className="entry-main">
          <p className="ui-inline-loading" role="status">
            <span className="ui-spinner" aria-hidden="true" /> Einladung wird geladen …
          </p>
        </main>
      </div>
    );
  }

  if (!isSignedIn) {
    return (
      <div className="entry">
        <EntryBar />
        <main className="entry-main">
          <div className="entry-panel">
            <div>
              <h1 className="entry-title">Arbeitsbereich beitreten</h1>
              <p className="entry-desc">Erstelle ein Konto, um beizutreten. Deine Rolle wird aus diesem Link übernommen.</p>
            </div>
            <ButtonLink href={`/sign-up?redirect_url=${encodeURIComponent(`/join/${token}`)}`} variant="primary" size="lg">
              Konto erstellen
            </ButtonLink>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="entry">
      <EntryBar />
      <main className="entry-main">
        <p className="entry-desc" role="status">{message}</p>
      </main>
    </div>
  );
}

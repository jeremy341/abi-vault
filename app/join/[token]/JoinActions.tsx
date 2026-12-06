"use client";

import { useAuth, useOrganizationList } from "@clerk/nextjs";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button, ButtonLink, FormError } from "@/components/kit";
import { InlineLoading } from "@/components/ui/loading-state";
import { acceptRoleInviteLink } from "@/features/people/actions/invite-links";
import { authEntryHref } from "@/lib/auth/sign-in-destination";

export function JoinActions({ token }: { token: string }) {
  const router = useRouter();
  const { isLoaded, isSignedIn } = useAuth();
  const { setActive } = useOrganizationList();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");
  const [acceptedOrganization, setAcceptedOrganization] = useState<string>();

  function join() {
    if (!setActive || pending) return;

    setMessage("");
    startTransition(async () => {
      let organizationId = acceptedOrganization;
      try {
        if (!organizationId) {
          const result = await acceptRoleInviteLink(token);
          if (!result.ok) {
            setMessage(
              result.error === "ACCESS_BLOCKED"
                ? "Dein Zugang ist gesperrt. Frag einen Admin deiner Klasse, wenn du Hilfe brauchst."
                : result.error === "LINK_EXPIRED" || result.error === "LINK_ALREADY_USED" || result.error === "INVALID_LINK"
                  ? "Der Link ist nicht mehr gültig. Frag einen Admin deiner Klasse nach einem neuen Link."
                  : "Du konntest der Klasse gerade nicht beitreten. Versuch es noch einmal.",
            );
            return;
          }
          organizationId = result.organizationId;
          setAcceptedOrganization(organizationId);
        }

        await setActive({ organization: organizationId });
        router.replace("/dashboard");
      } catch {
        setMessage(organizationId
          ? "Du bist beigetreten. Die Übersicht konnte gerade nicht geöffnet werden. Versuch es noch einmal."
          : "Du konntest der Klasse gerade nicht beitreten. Versuch es noch einmal.");
      }
    });
  }

  if (!isLoaded || (isSignedIn && !setActive)) return <InlineLoading label="Konto wird geladen …" />;

  if (!isSignedIn) {
    const destination = `/join/${token}`;
    return (
      <div className="entry-join-actions">
        <ButtonLink href={authEntryHref("sign-up", destination)} variant="primary" size="lg">
          Konto erstellen
        </ButtonLink>
        <Link className="av-clerk-link" href={authEntryHref("sign-in", destination)}>Schon ein Konto? Anmelden</Link>
      </div>
    );
  }

  return (
    <div className="entry-join-actions">
      <Button variant="primary" size="lg" onClick={join} disabled={pending}>
        {pending ? "Wird geöffnet …" : acceptedOrganization ? "Zur Übersicht" : "Einladung annehmen"}
      </Button>
      <FormError message={message} />
    </div>
  );
}

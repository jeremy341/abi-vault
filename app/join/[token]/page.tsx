"use client";

import { useAuth, useOrganizationList } from "@clerk/nextjs";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { acceptRoleInviteLink } from "@/features/people/actions/invite-links";
import AbiLogo from "@/components/AbiLogo";
import styles from "@/components/ui/entry-panel.module.css";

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
      <main className={styles.page}>
        <section className={styles.section}>
          <div className={`${styles.panel} ${styles.status}`} role="status">
            Einladung wird geladen …
          </div>
        </section>
      </main>
    );
  }

  if (!isSignedIn) {
    return (
      <main className={styles.page}>
        <header className={styles.header}>
          <AbiLogo />
        </header>
        <section className={styles.section}>
          <div className={styles.panel}>
            <h1 className={styles.heading}>Arbeitsbereich beitreten</h1>
            <p className={styles.description}>
              Erstelle ein Konto bei Clerk, um diesem Arbeitsbereich beizutreten. Deine Rolle wird automatisch aus diesem Link übernommen.
            </p>
            <Link
              href={`/sign-up?redirect_url=${encodeURIComponent(`/join/${token}`)}`}
              className={`${styles.action} mt-5`}
            >
              Konto mit Clerk erstellen
            </Link>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <AbiLogo />
      </header>
      <section className={styles.section}>
        <div className={`${styles.panel} ${styles.status}`} role="status">
          {message}
        </div>
      </section>
    </main>
  );
}

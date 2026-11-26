import { SignOutButton } from "@clerk/nextjs";
import { Ban, LockKeyhole } from "lucide-react";
import EntryBar from "@/components/EntryBar";
import { RecheckAccess } from "@/components/admin/RecheckAccess";
import { Badge, Button, Hero } from "@/components/kit";
import { describeLockEnd } from "@/lib/admin/lock-end";
import type { Restriction } from "@/lib/auth/restriction";

/** What a locked or banned member sees instead of the app. */
export function RestrictedScreen({ restriction, canSignOut }: { restriction: Restriction; canSignOut: boolean }) {
  const banned = restriction.kind === "banned";
  const end = !banned && restriction.until ? describeLockEnd(restriction.until) : null;
  const Icon = banned ? Ban : LockKeyhole;

  return (
    <div className="entry">
      <EntryBar />
      <main className="entry-main locked-main">
        <div className="locked">
          <header className="locked-head">
            <Badge tone={banned ? "danger" : "warning"}>
              <Icon aria-hidden="true" />
              {banned ? "Gebannt" : "Gesperrt"}
            </Badge>
            <h1 className="locked-title">{banned ? "Du wurdest gebannt" : "Dein Zugang ist gesperrt"}</h1>
            <p className="locked-lede">
              {banned
                ? "Du hast keinen Zugang mehr zu diesem Arbeitsbereich. Das ändert sich erst, wenn ein Administrator den Bann aufhebt."
                : "Solange die Sperre gilt, kannst du in diesem Arbeitsbereich nichts ansehen oder ändern."}
            </p>
          </header>

          {banned ? null : (
            <Hero className="ui-hero locked-hero" label={end ? "Gesperrt bis" : "Dauer der Sperre"} value={end ? end.day : "Ohne Enddatum"}>
              <p className="locked-when">
                {end ? (
                  <>
                    <span>{end.detail}</span>
                    <b>{end.left}</b>
                  </>
                ) : (
                  <span>Die Sperre gilt, bis ein Administrator sie aufhebt.</span>
                )}
              </p>
              <LockKeyhole className="locked-mark" aria-hidden="true" />
            </Hero>
          )}

          <section className="locked-reason" aria-labelledby="locked-reason-title">
            <h2 id="locked-reason-title">Grund</h2>
            <p>{restriction.reason}</p>
          </section>

          <p className="locked-help">Wenn du das für einen Fehler hältst, wende dich an einen Administrator.</p>

          <div className="locked-actions">
            <RecheckAccess />
            {canSignOut ? (
              <SignOutButton>
                <Button size="lg">Abmelden</Button>
              </SignOutButton>
            ) : null}
          </div>
        </div>
      </main>
    </div>
  );
}

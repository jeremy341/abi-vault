"use client";

import { SignIn, useAuth } from "@clerk/nextjs";
import { InlineLoading } from "@/components/ui/loading-state";

export default function LoginForm({
  redirectUrl,
  isEntryRoute,
}: {
  redirectUrl: string;
  isEntryRoute: boolean;
}) {
  const { isLoaded, isSignedIn } = useAuth();
  const openingWorkspace = isEntryRoute && isLoaded && isSignedIn;

  return (
    <>
      {openingWorkspace ? (
        <InlineLoading label="Arbeitsbereich wird geöffnet …" />
      ) : (
        <div>
          <h1 className="entry-title">Anmelden</h1>
          <p className="entry-desc">Melde dich an, um deinen Arbeitsbereich zu öffnen.</p>
        </div>
      )}
      {/* Keep Clerk mounted so it can complete the session and perform its own redirect. */}
      <div hidden={openingWorkspace}>
        <SignIn
          fallbackRedirectUrl={redirectUrl}
          fallback={<InlineLoading label="Anmeldung wird geladen …" />}
        />
      </div>
    </>
  );
}

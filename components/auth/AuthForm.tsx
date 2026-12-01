"use client";

import { SignIn, SignUp, useAuth } from "@clerk/nextjs";
import { AuthProgress, WorkspaceOpening } from "./AuthFrame";

const appearance = {
  elements: {
    // Let Clerk supply the correct heading on password, verification, and recovery steps too.
    header: "auth-form-heading",
    headerTitle: "auth-title",
    headerSubtitle: "auth-description",
  },
};

export function AuthForm({ mode, destination, entry }: {
  mode: "sign-in" | "sign-up"; destination: string; entry: boolean;
}) {
  const { isLoaded, isSignedIn } = useAuth();
  const opening = isLoaded && isSignedIn;
  const signup = mode === "sign-up";
  const Form = signup ? SignUp : SignIn;

  return (
    <>
      {/* Never unmount Clerk mid-redirect. An invitation, factor or callback can still need input. */}
      <div className="auth-widget" hidden={opening && entry}>
        <Form
          appearance={appearance}
          fallbackRedirectUrl={destination}
          fallback={opening ? <WorkspaceOpening /> : <AuthProgress
            title={signup ? "Konto erstellen" : "Anmelden"}
            label={signup ? "Registrierung wird geladen …" : "Anmeldung wird geladen …"}
          />}
        />
      </div>
      {opening && <div className="auth-handoff"><WorkspaceOpening /></div>}
    </>
  );
}

"use client";

import { useClerk, useSession, useSessionList, useUser } from "@clerk/nextjs";
import { useAccess } from "@/components/auth/AccessProvider";
import { AccountMenuView, type Placement } from "./AccountMenuView";

export default function AccountMenu({ placement = "sidebar" }: { placement?: Placement }) {
  const { localMode } = useAccess();
  return localMode ? <span className="av-account-local">Lokales Konto</span> : <ClerkAccountMenu placement={placement} />;
}

function ClerkAccountMenu({ placement }: { placement: Placement }) {
  const { signOut } = useClerk();
  const { user, isLoaded } = useUser();
  const { session } = useSession();
  const { sessions, setActive } = useSessionList();

  return <AccountMenuView
    placement={placement}
    state={!isLoaded || (user && !session) ? "loading" : user ? "active" : "signed-out"}
    name={user?.fullName || user?.username || user?.primaryEmailAddress?.emailAddress || "Mein Konto"}
    email={user?.primaryEmailAddress?.emailAddress}
    imageUrl={user?.hasImage ? user.imageUrl : undefined}
    otherSessions={(sessions ?? []).flatMap((s) => s.status === "active" && s.id !== session?.id && s.user
      ? [{ id: s.id, label: s.user.primaryEmailAddress?.emailAddress || s.user.fullName || "Anderes Konto" }]
      : [])}
    switchSession={async (id) => {
      if (!setActive) throw new Error("Session not ready");
      await setActive({ session: id, redirectUrl: "/dashboard" });
    }}
    signOut={async () => {
      if (!session) throw new Error("No active session");
      await signOut({ sessionId: session.id, redirectUrl: "/sign-in" });
    }}
  />;
}

"use client";

import { useClerk, useSession, useSessionList, useUser } from "@clerk/nextjs";
import { useAccess } from "@/components/auth/AccessProvider";
import type { AppRole } from "@/features/auth/permissions";
import { AccountMenuView, type AccountMenuContext } from "./AccountMenuView";

type Props = AccountMenuContext & {
  closeSheetForProfile?: (openProfile: () => void) => void;
};

export default function AccountMenu({ closeSheetForProfile, ...context }: Props) {
  const { localMode, role } = useAccess();
  return localMode
    ? <AccountMenuView {...context} state="local" name="Lokales Konto" role={role} />
    : <ClerkAccountMenu {...context} closeSheetForProfile={closeSheetForProfile} role={role} />;
}

function ClerkAccountMenu({ closeSheetForProfile, role, ...context }: Props & { role: AppRole | null }) {
  const { signOut, openUserProfile } = useClerk();
  const { user, isLoaded } = useUser();
  const { session } = useSession();
  const { sessions, setActive } = useSessionList();

  // Let Clerk own the modal, its subpages and its security checks.
  function openProfile() {
    openUserProfile({ appearance: { elements: {
      modalBackdrop: "av-clerk-modal-backdrop av-account-dialog-overlay",
      modalContent: "av-clerk-modal av-account-dialog",
      cardBox: "av-clerk-card-box av-account-dialog-body",
      modalCloseButton: "av-clerk-modal-close av-account-dialog-close",
      header: "av-clerk-profile-header",
      headerTitle: "av-clerk-profile-header-title",
    } } });
  }

  return <AccountMenuView
    {...context}
    state={!isLoaded || (user && !session) ? "loading" : user ? "active" : "signed-out"}
    name={user?.fullName || user?.username || user?.primaryEmailAddress?.emailAddress || "Mein Konto"}
    role={role}
    email={user?.primaryEmailAddress?.emailAddress}
    imageUrl={user?.hasImage ? user.imageUrl : undefined}
    clerkActions={{
      onProfile: closeSheetForProfile ? () => closeSheetForProfile(openProfile) : openProfile,
      otherSessions: (sessions ?? []).flatMap((s) => s.status === "active" && s.id !== session?.id && s.user
        ? [{ id: s.id, label: s.user.primaryEmailAddress?.emailAddress || s.user.fullName || "Anderes Konto" }]
        : []),
      switchSession: async (id) => {
        if (!setActive) throw new Error("Session not ready");
        await setActive({ session: id, redirectUrl: "/dashboard" });
      },
      signOut: async () => {
        if (!session) throw new Error("No active session");
        await signOut({ sessionId: session.id, redirectUrl: "/sign-in" });
      },
    }}
  />;
}

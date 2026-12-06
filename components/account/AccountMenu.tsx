"use client";

import { useClerk, useSession, useSessionList, useUser } from "@clerk/nextjs";
import { useAccess } from "@/components/auth/AccessProvider";
import { AccountMenuView, type Placement } from "./AccountMenuView";

type Props = {
  placement?: Placement;
  closeSheetForProfile?: (openProfile: () => void) => void;
};

export default function AccountMenu({ placement = "sidebar", closeSheetForProfile }: Props) {
  const { localMode } = useAccess();
  return localMode ? <span className="av-account-local">Lokales Konto</span> : <ClerkAccountMenu placement={placement} closeSheetForProfile={closeSheetForProfile} />;
}

function ClerkAccountMenu({ placement, closeSheetForProfile }: Props & { placement: Placement }) {
  const { signOut, openUserProfile } = useClerk();
  const { user, isLoaded } = useUser();
  const { session } = useSession();
  const { sessions, setActive } = useSessionList();

  // Let Clerk own the modal, its subpages and any security/reverification
  // layers. An app dialog around an embedded UserProfile would trap its portals.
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
    onProfile={closeSheetForProfile ? () => closeSheetForProfile(openProfile) : openProfile}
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

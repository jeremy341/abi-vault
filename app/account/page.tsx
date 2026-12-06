import { UserProfile } from "@clerk/nextjs";
import { auth } from "@clerk/nextjs/server";
import { ArrowLeft } from "lucide-react";
import { ButtonLink } from "@/components/kit";
import { redirect } from "next/navigation";
import { InlineLoading } from "@/components/ui/loading-state";
import { isLocalMode } from "@/lib/auth/local";
import { authEntryHref } from "@/lib/auth/sign-in-destination";
import "@/components/account/account.css";

export const metadata = { title: "Profil und Sicherheit · Abi Vault" };

export default async function AccountPage() {
  const local = isLocalMode();
  if (!local && !(await auth()).isAuthenticated) redirect(authEntryHref("sign-in", "/account"));
  return <main className="av-account-page">
    <ButtonLink href="/dashboard" variant="ghost" size="lg" className="av-account-back"><ArrowLeft aria-hidden="true" />Zur Übersicht</ButtonLink>
    <h1>Profil und Sicherheit</h1>
    {local ? <p>Im lokalen Modus ist kein Clerk-Konto verbunden.</p> :
      <>
        <p>Hier änderst du dein Profil und schützt dein Konto.</p>
        <UserProfile routing="hash" apiKeysProps={{ hide: true }} fallback={<InlineLoading label="Profil wird geladen …" />} />
      </>}
  </main>;
}

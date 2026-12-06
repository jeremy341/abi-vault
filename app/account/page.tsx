import { UserProfile } from "@clerk/nextjs";
import { auth } from "@clerk/nextjs/server";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { InlineLoading } from "@/components/ui/loading-state";
import { isLocalMode } from "@/lib/auth/local";
import { authEntryHref } from "@/lib/auth/sign-in-destination";
import "@/components/account/account.css";

export const metadata = { title: "Mein Konto · Abi Vault" };

export default async function AccountPage() {
  const local = isLocalMode();
  if (!local && !(await auth()).isAuthenticated) redirect(authEntryHref("sign-in", "/account"));
  return <main className="av-account-page">
    <Link href="/dashboard" className="av-account-back"><ArrowLeft aria-hidden="true" />Zur Übersicht</Link>
    <h1>Mein Konto</h1>
    {local ? <p>Im lokalen Modus ist kein Clerk-Konto verbunden.</p> :
      <UserProfile
        routing="hash"
        appearance={{ elements: { header: "av-clerk-profile-header", headerTitle: "av-clerk-profile-header-title" } }}
        fallback={<InlineLoading label="Profil wird geladen …" />}
      />}
  </main>;
}

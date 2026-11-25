import { SignUp } from "@clerk/nextjs";
import EntryBar from "@/components/EntryBar";

export default function SignUpPage({ redirectUrl = "/dashboard" }: { redirectUrl?: string }) {
  return (
    <div className="entry">
      <EntryBar />
      <main className="entry-main">
        <div className="entry-panel">
          {/* Clerk's own card header is hidden, so the page supplies the visible heading. */}
          <div>
            <h1 className="entry-title">Konto erstellen</h1>
            <p className="entry-desc">Registriere dich, um mit Abi Vault zu arbeiten.</p>
          </div>
          <SignUp fallbackRedirectUrl={redirectUrl} />
        </div>
      </main>
    </div>
  );
}

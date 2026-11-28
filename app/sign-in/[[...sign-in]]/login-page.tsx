import { SignIn } from "@clerk/nextjs";
import EntryBar from "@/components/EntryBar";

export default async function SignInPage({
  searchParams,
}: {
  searchParams?: Promise<{ redirect_url?: string }>;
}) {
  const params = await searchParams;
  const redirectUrl = params?.redirect_url?.startsWith("/")
    ? params.redirect_url
    : "/dashboard";

  return (
    <div className="entry">
      <EntryBar />
      <main className="entry-main">
        <div className="entry-panel">
          {/* Clerk's own card header is hidden, so the page supplies the visible heading. */}
          <div>
            <h1 className="entry-title">Anmelden</h1>
            <p className="entry-desc">Melde dich an, um deinen Arbeitsbereich zu öffnen.</p>
          </div>
          <SignIn fallbackRedirectUrl={redirectUrl} />
        </div>
      </main>
    </div>
  );
}

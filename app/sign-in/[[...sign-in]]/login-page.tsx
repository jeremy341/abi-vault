import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import EntryBar from "@/components/EntryBar";
import { isLocalMode } from "@/lib/auth/local";
import { signInDestination } from "@/lib/auth/sign-in-destination";
import LoginForm from "./login-form";

export default async function SignInPage({
  params,
  searchParams,
}: {
  params: Promise<{ "sign-in"?: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [route, query] = await Promise.all([params, searchParams]);
  const redirectUrl = signInDestination(query.redirect_url);
  // OAuth, email links and session tasks stay with Clerk.
  const isEntryRoute =
    !route["sign-in"]?.length &&
    !Object.keys(query).some((key) => key.startsWith("__clerk") || key === "ticket");

  if (isEntryRoute && (isLocalMode() || (await auth()).isAuthenticated)) {
    redirect(redirectUrl);
  }

  return (
    <div className="entry">
      <EntryBar />
      <main className="entry-main">
        <div className="entry-panel">
          <LoginForm redirectUrl={redirectUrl} isEntryRoute={isEntryRoute} />
        </div>
      </main>
    </div>
  );
}

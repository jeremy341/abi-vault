import { SignIn } from "@clerk/nextjs";
import AbiLogo from "@/components/AbiLogo";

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
    <main className="soft-grid flex min-h-[100dvh] flex-col overflow-y-auto text-[var(--ui-ink)]">
      <header className="px-6 py-6 sm:px-10 sm:py-8">
        <AbiLogo />
      </header>

      <section className="flex flex-1 items-start justify-center px-5 pb-24 pt-6 sm:items-center sm:px-8 sm:pt-8">
        <div className="flex w-full max-w-md flex-col gap-6">
          {/* Clerk's own card header is hidden, so the page supplies the visible heading. */}
          <div>
            <h1 className="text-2xl font-semibold leading-8 tracking-[-0.02em]">Anmelden</h1>
            <p className="mt-1 text-sm leading-5 text-[var(--auth-muted)]">
              Melde dich bei Abi Vault an, um deinen Arbeitsbereich zu öffnen.
            </p>
          </div>
          <SignIn fallbackRedirectUrl={redirectUrl} />
        </div>
      </section>
    </main>
  );
}

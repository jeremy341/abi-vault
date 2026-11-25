import { SignIn } from "@clerk/nextjs";
import AbiLogo from "@/components/AbiLogo";
import styles from "@/components/ui/entry-panel.module.css";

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
    <main className={styles.page}>
      <header className={styles.header}>
        <AbiLogo />
      </header>

      <section className={styles.section}>
        <div className={styles.panel}>
          {/* Clerk's own card header is hidden, so the page supplies the visible heading. */}
          <div>
            <h1 className={styles.heading}>Anmelden</h1>
            <p className={styles.description}>
              Melde dich bei Abi Vault an, um deinen Arbeitsbereich zu öffnen.
            </p>
          </div>
          <div className={styles.form}>
            <SignIn fallbackRedirectUrl={redirectUrl} />
          </div>
        </div>
      </section>
    </main>
  );
}

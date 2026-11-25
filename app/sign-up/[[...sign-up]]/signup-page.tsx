import { SignUp } from "@clerk/nextjs";
import AbiLogo from "@/components/AbiLogo";
import styles from "@/components/ui/entry-panel.module.css";

export default function SignUpPage({ redirectUrl = "/dashboard" }: { redirectUrl?: string }) {
  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <AbiLogo />
      </header>

      <section className={styles.section}>
        <div className={styles.panel}>
          {/* Clerk's own card header is hidden, so the page supplies the visible heading. */}
          <div>
            <h1 className={styles.heading}>Konto erstellen</h1>
            <p className={styles.description}>
              Registriere dich, um mit Abi Vault zu arbeiten.
            </p>
          </div>
          <div className={styles.form}>
            <SignUp fallbackRedirectUrl={redirectUrl} />
          </div>
        </div>
      </section>
    </main>
  );
}

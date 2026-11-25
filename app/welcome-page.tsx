import Link from "next/link";
import { auth } from "@clerk/nextjs/server";
import AbiLogo from "@/components/AbiLogo";
import { isLocalMode } from "@/lib/auth/local";
import { welcomeLinksFor, type WelcomeLink } from "@/lib/auth/welcome-links";
import styles from "./welcome-page.module.css";

const linkContent: Record<WelcomeLink, { href: string; label: string }> = {
  signIn: { href: "/sign-in", label: "Anmelden" },
  signUp: { href: "/sign-up", label: "Registrieren" },
  dashboard: { href: "/dashboard", label: "Übersicht" },
};

export default async function StartPage() {
  // Local mode has no sign-in, so every visitor is the local administrator.
  const signedIn = isLocalMode() ? true : (await auth()).isAuthenticated;
  const links = welcomeLinksFor(signedIn);

  return (
    <main className={`${styles.page} soft-grid flex min-h-[100dvh] flex-col overflow-hidden`}>
      <header className={`${styles.header} px-6 py-6 sm:px-8 sm:py-8`}>
        <AbiLogo />
      </header>

      <section className={`${styles.hero} flex flex-1 items-center justify-center px-6 py-16 text-center sm:py-20`}>
        <div className={styles.copy}>
          <h1 className={styles.title}>Klassenfinanzen, klar im Blick.</h1>

          <p className={styles.lede}>
            Einnahmen, Ausgaben, Belege und Spendenziele an einem Ort.
          </p>

          <nav aria-label="Einstieg" className={styles.actions}>
            {links.map((link) => (
              <Link key={link} href={linkContent[link].href} className={`action-link ${styles.action}`}>
                {linkContent[link].label}
              </Link>
            ))}
          </nav>
        </div>
      </section>
    </main>
  );
}

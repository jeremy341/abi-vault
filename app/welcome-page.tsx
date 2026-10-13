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
      {/* Header: the logo links back to the welcome screen. */}
      <header className={`${styles.header} px-6 py-8 sm:px-8 sm:py-10`}>
        <AbiLogo />
      </header>

      {/* Main content: this is the centered welcome area. */}
      <section className={`${styles.hero} flex min-h-[75vh] items-center justify-center px-6 py-20 text-center`}>
        <div className="max-w-2xl">
          <h1 className="text-balance text-5xl font-semibold leading-tight tracking-tight sm:text-7xl">
            Klassenfinanzen, klar im Blick.
          </h1>

          <p className="mx-auto mt-6 max-w-xl text-base leading-7 text-muted sm:text-lg">
            Einnahmen, Ausgaben, Belege und Spendenziele an einem Ort.
          </p>

          <div className={styles.actions}>
            {links.map((link) => (
              <Link key={link} href={linkContent[link].href} className="action-link">
                {linkContent[link].label}
              </Link>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}

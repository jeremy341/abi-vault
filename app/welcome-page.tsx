import { auth } from "@clerk/nextjs/server";
import { AbiMark } from "@/components/AbiMark";
import { ButtonLink } from "@/components/kit";
import { Wave } from "@/components/landing/Wave";
import { isLocalMode } from "@/lib/auth/local";
import { welcomeLinksFor, type WelcomeLink } from "@/lib/auth/welcome-links";

const linkContent: Record<WelcomeLink, { href: string; label: string }> = {
  signIn: { href: "/sign-in", label: "Anmelden" },
  signUp: { href: "/sign-up", label: "Registrieren" },
  dashboard: { href: "/dashboard", label: "Zur Übersicht" },
};

/** The front door: one screen that says what this is and lets people in. */
export default async function StartPage() {
  // Local mode has no sign-in, so every visitor is the local administrator.
  const signedIn = isLocalMode() ? true : (await auth()).isAuthenticated;
  const links = welcomeLinksFor(signedIn);

  return (
    <main className="landing">
      <p className="landing-brand">
        <AbiMark className="shell-mark" />
        <b>Abi Vault</b>
      </p>

      <div className="landing-hero">
        <div className="landing-hero-copy">
          <h1>
            Klassenfinanzen,
            <strong>klar im Blick.</strong>
          </h1>
          <p>Einnahmen, Ausgaben, Belege und Sparziele eures Abi-Jahrgangs an einem Ort.</p>
          <nav aria-label="Einstieg" className="landing-actions">
            {links.map((link, index) => (
              <ButtonLink key={link} href={linkContent[link].href} size="lg" variant={index === 0 ? "primary" : "secondary"}>
                {linkContent[link].label}
              </ButtonLink>
            ))}
          </nav>
        </div>
        <div className="landing-hero-art"><AbiMark bare /></div>
      </div>

      <Wave />
    </main>
  );
}

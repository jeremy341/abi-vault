import { FileText, ReceiptText, WalletCards } from "lucide-react";
import { auth } from "@clerk/nextjs/server";
import EntryBar from "@/components/EntryBar";
import { ButtonLink } from "@/components/kit";
import { isLocalMode } from "@/lib/auth/local";
import { welcomeLinksFor, type WelcomeLink } from "@/lib/auth/welcome-links";

const linkContent: Record<WelcomeLink, { href: string; label: string }> = {
  signIn: { href: "/sign-in", label: "Anmelden" },
  signUp: { href: "/sign-up", label: "Registrieren" },
  dashboard: { href: "/dashboard", label: "Zur Übersicht" },
};

const points = [
  { icon: ReceiptText, title: "Jede Buchung nachvollziehbar", text: "Einnahmen und Ausgaben mit Kategorie, Kasse und der Person, die sie erfasst hat." },
  { icon: FileText, title: "Belege direkt an der Ausgabe", text: "Kassenbon fotografieren, zuordnen und prüfen lassen." },
  { icon: WalletCards, title: "Kasse zählen und abgleichen", text: "Gezählten Betrag mit dem Buchbestand vergleichen. Jede Prüfung bleibt im Protokoll." },
];

export default async function StartPage() {
  // Local mode has no sign-in, so every visitor is the local administrator.
  const signedIn = isLocalMode() ? true : (await auth()).isAuthenticated;
  const links = welcomeLinksFor(signedIn);

  return (
    <div className="entry">
      <EntryBar />
      <main className="welcome">
        <div className="welcome-head">
          <h1 className="welcome-title">Klassenfinanzen, klar im Blick.</h1>
          <p className="welcome-lede">Einnahmen, Ausgaben, Belege und Spendenziele eures Abi-Jahrgangs an einem Ort.</p>
          <nav aria-label="Einstieg" className="ui-page-actions">
            {links.map((link) => (
              <ButtonLink key={link} href={linkContent[link].href} size="lg" variant={link === "signUp" ? "secondary" : "primary"}>
                {linkContent[link].label}
              </ButtonLink>
            ))}
          </nav>
        </div>

        <ul className="welcome-points">
          {points.map((point) => (
            <li key={point.title}>
              <point.icon aria-hidden="true" />
              <h2>{point.title}</h2>
              <p>{point.text}</p>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}

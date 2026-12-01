"use client";

import { ClerkProvider } from "@clerk/nextjs";
import { deDE } from "@clerk/localizations/de-DE";
import type { ReactNode } from "react";
import { getClerkAppearance } from "@/components/clerk-appearance";

// Keep the app's familiar German voice on the first step; preserve all other Clerk translations.
const entryLocale = {
  ...deDE,
  signIn: { ...deDE.signIn, start: {
    ...deDE.signIn?.start,
    title: "Anmelden", titleCombined: "Anmelden",
    subtitle: "Öffne deinen Abi-Vault-Arbeitsbereich.", subtitleCombined: "Öffne deinen Abi-Vault-Arbeitsbereich.",
    actionText: "Noch kein Konto?", actionLink: "Registrieren",
  } },
  signUp: { ...deDE.signUp, start: {
    ...deDE.signUp?.start,
    title: "Konto erstellen", titleCombined: "Konto erstellen",
    subtitle: "Mit dem Einladungslink deiner Klasse trittst du anschließend dem Arbeitsbereich bei.", subtitleCombined: "Mit dem Einladungslink deiner Klasse trittst du anschließend dem Arbeitsbereich bei.",
    actionText: "Schon ein Konto?", actionLink: "Anmelden",
  } },
};

export default function ClerkThemeProvider({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <ClerkProvider
      localization={entryLocale}
      appearance={getClerkAppearance()}
    >
      {children}
    </ClerkProvider>
  );
}

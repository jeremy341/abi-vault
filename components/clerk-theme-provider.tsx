"use client";

import { ClerkProvider } from "@clerk/nextjs";
import { deDE } from "@clerk/localizations/de-DE";
import type { ReactNode } from "react";
import { getClerkAppearance } from "@/components/clerk-appearance";

export default function ClerkThemeProvider({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <ClerkProvider
      localization={deDE}
      appearance={getClerkAppearance()}
    >
      {children}
    </ClerkProvider>
  );
}

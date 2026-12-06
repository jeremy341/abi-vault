"use client";

import { ClerkProvider } from "@clerk/nextjs";
import { useEffect, type ReactNode } from "react";
import { clerkLocalization } from "@/components/auth/clerk-localization";
import { getClerkAppearance } from "@/components/clerk-appearance";

const appearance = getClerkAppearance();
const managedLabels = [
  ["button.av-clerk-modal-close[aria-label='Close modal']", "Schließen"],
  [".av-clerk-otp-input-container input[aria-label='Enter verification code']", "Bestätigungscode eingeben"],
  [".av-account-dialog[role='dialog']:not([aria-label]):not([aria-labelledby])", "Profil und Sicherheit"],
] as const;

export default function ClerkThemeProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    const viewport = window.visualViewport;
    const overlaySelector = ".av-account-dialog-overlay";

    function fitProfile(overlay: HTMLElement) {
      // iOS leaves the layout viewport tall while the software keyboard is open.
      // Keep pinch zoom under browser control.
      if (viewport?.scale === 1) {
        overlay.style.setProperty("--profile-viewport-height", `${viewport.height}px`);
        overlay.style.setProperty("--profile-viewport-top", `${viewport.offsetTop}px`);
      } else {
        overlay.style.removeProperty("--profile-viewport-height");
        overlay.style.removeProperty("--profile-viewport-top");
      }
    }

    function fitOpenProfile() {
      document.querySelectorAll<HTMLElement>(overlaySelector).forEach(fitProfile);
    }

    // These accessible names are hard-coded or absent in Clerk UI, outside its localization keys.
    function labelControls(root: Element) {
      if (root instanceof HTMLElement && root.matches(overlaySelector)) fitProfile(root);
      root.querySelectorAll<HTMLElement>(overlaySelector).forEach(fitProfile);

      for (const [selector, label] of managedLabels) {
        if (root.matches(selector)) root.setAttribute("aria-label", label);
        root.querySelectorAll(selector).forEach((control) => control.setAttribute("aria-label", label));
      }
    }

    labelControls(document.body);
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (node instanceof Element) labelControls(node);
        }
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
    viewport?.addEventListener("resize", fitOpenProfile);
    viewport?.addEventListener("scroll", fitOpenProfile);
    return () => {
      observer.disconnect();
      viewport?.removeEventListener("resize", fitOpenProfile);
      viewport?.removeEventListener("scroll", fitOpenProfile);
    };
  }, []);

  return <ClerkProvider localization={clerkLocalization} appearance={appearance}>{children}</ClerkProvider>;
}

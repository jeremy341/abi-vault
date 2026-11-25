/* Clerk appearance in the Egg-style monochrome system: ink on surface, borders as box-shadows,
   6px controls and 8px containers, 44px targets. Dark mode uses the same tokens as globals.css
   (--ui-surface #1b1b1f, --ui-ink #f5f5f5). Control borders are 3:1 against their surface (WCAG 1.4.11). */
export function getClerkAppearance(dark: boolean) {
  const surface = dark ? "#1b1b1f" : "#ffffff";
  const ink = dark ? "#f5f5f5" : "#1d1d1f";
  const onInk = dark ? "#111113" : "#fafafa";
  const muted = dark ? "#a1a1aa" : "#5f5f66"; // 7.2:1 dark, 6.2:1 light
  const danger = dark ? "#f87171" : "#b91c1c";

  // Surface and hairline classes. Clerk's own styles are beaten with the ! prefix.
  const surfaceClass = dark ? "!bg-[#1b1b1f]" : "!bg-white";
  const inkClass = dark ? "!text-[#f5f5f5]" : "!text-[#1d1d1f]";
  const mutedClass = dark ? "!text-[#a1a1aa]" : "!text-[#5f5f66]";
  const hover = dark ? "hover:!bg-white/10" : "hover:!bg-black/[0.04]";
  const primaryFill = dark ? "!bg-[#f5f5f5] !text-[#111113]" : "!bg-[#1d1d1f] !text-[#fafafa]";

  // Container edge: a 1px shadow ring plus a soft lift.
  const cardShadow = dark
    ? "!shadow-[0_0_0_1px_rgb(255_255_255/0.14),0_12px_32px_rgb(0_0_0/0.4)]"
    : "!shadow-[0_0_0_1px_rgb(0_0_0/0.1),0_12px_32px_rgb(0_0_0/0.06)]";
  // Control edge: stronger, so inputs and social buttons are identifiable (WCAG 1.4.11).
  const controlShadow = dark
    ? "!shadow-[0_0_0_1px_#76767f]"
    : "!shadow-[0_0_0_1px_#8a8a92]";
  const focusOutline =
    "focus-visible:!outline-2 focus-visible:!outline-offset-2 focus-visible:!outline-[var(--ui-border-focus)]";
  const controlFocus = "focus:!outline-2 focus:!outline-offset-1 focus:!outline-[var(--ui-border-focus)]";
  // Internal rules (dividers) stay as borders; they separate regions rather than define controls.
  const divider = dark ? "!border-white/15" : "!border-black/10";

  return {
    variables: {
      colorBackground: surface,
      colorPrimary: ink,
      colorTextOnPrimaryBackground: onInk,
      colorForeground: ink,
      colorText: ink,
      colorTextSecondary: muted,
      colorMutedForeground: muted,
      colorDanger: danger,
      colorInput: surface,
      colorInputForeground: ink,
      borderRadius: "6px",
      fontFamily: "var(--font-geist-sans)",
    },
    elements: {
      rootBox: "w-full",
      cardBox: "w-full shadow-none",
      card: `w-full !rounded-[8px] p-2 ${surfaceClass} ${cardShadow}`,
      header: "hidden",
      formButtonPrimary: `!min-h-11 !rounded-[6px] ${primaryFill} !shadow-none hover:opacity-85 ${focusOutline}`,
      formFieldInput: `!min-h-11 !rounded-[6px] ${surfaceClass} ${inkClass} ${controlShadow} ${controlFocus}`,
      socialButtonsBlockButton: `!min-h-11 !rounded-[6px] ${surfaceClass} ${inkClass} ${controlShadow} ${hover} ${focusOutline}`,
      footer: `!rounded-b-[8px] ${surfaceClass}`,
      footerActionLink: `inline-flex min-h-11 items-center ${inkClass} underline underline-offset-4 ${focusOutline}`,
      avatarBox: "size-8 md:size-10",
      userButtonPopoverCard: `w-72 !rounded-[8px] ${surfaceClass} ${inkClass} ${cardShadow}`,
      userButtonPopoverMain: inkClass,
      userPreviewMainIdentifier: inkClass,
      userPreviewSecondaryIdentifier: mutedClass,
      userButtonPopoverActionButton: `!min-h-11 !rounded-[6px] ${inkClass} ${hover} ${focusOutline}`,
      userButtonPopoverActionButtonText: inkClass,
      userButtonPopoverFooter: `${divider} ${surfaceClass} ${mutedClass}`,
      userButtonPopoverFooterAction: mutedClass,
      userButtonPopoverFooterActionText: mutedClass,
      modalContent: `!rounded-[8px] ${surfaceClass} ${inkClass} ${cardShadow}`,
      userProfileRootBox: `w-[min(52rem,calc(100vw-2rem))] max-h-[min(40rem,calc(100vh-2rem))] overflow-auto !rounded-[8px] ${surfaceClass} ${inkClass} ${cardShadow}`,
      userProfilePage: `!rounded-[8px] ${surfaceClass} ${inkClass}`,
      userProfileNavbar: `${divider} ${surfaceClass}`,
      userProfileSection: `${divider} ${inkClass}`,
      userProfileSection__profile: `${divider} ${inkClass}`,
      userProfileSection__emailAddresses: `${divider} ${inkClass}`,
      userProfileSection__phoneNumbers: `${divider} ${inkClass}`,
      userProfileSection__connectedAccounts: `${divider} ${inkClass}`,
    },
  };
}

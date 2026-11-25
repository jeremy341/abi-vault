/* Clerk controls follow the Orchard palette, 10px control / 14px container geometry and 44px targets. */
export function getClerkAppearance(dark: boolean) {
  const surface = dark ? "#1c1111" : "#fffafa";
  const ink = dark ? "#f2ecec" : "#302627";
  const onPrimary = dark ? "#1b1414" : "#ffffff";
  const primary = dark ? "#eb4b58" : "#ad2c3a";
  const muted = dark ? "#a19594" : "#594f50";
  const danger = dark ? "#ec7477" : "#c42b3e";

  // Surface and hairline classes. Clerk's own styles are beaten with the ! prefix.
  const surfaceClass = dark ? "!bg-[#1c1111]" : "!bg-[#fffafa]";
  const inkClass = dark ? "!text-[#f2ecec]" : "!text-[#302627]";
  const mutedClass = dark ? "!text-[#a19594]" : "!text-[#594f50]";
  const hover = dark ? "hover:!bg-white/10" : "hover:!bg-[#f6e3e2]";
  const primaryFill = dark
    ? "!bg-[#eb4b58] !text-[#1b1414]"
    : "!bg-[#cf193a] !text-white";
  const primaryHover = dark ? "hover:!bg-[#ec7477]" : "hover:!bg-[#ad2c3a]";

  const cardShadow = "!shadow-[var(--ui-modal-shadow)]";
  // Control edge: stronger, so inputs and social buttons are identifiable (WCAG 1.4.11).
  const controlShadow = dark
    ? "!shadow-[0_0_0_1px_#795657]"
    : "!shadow-[0_0_0_1px_#9c7275]";
  const focusOutline =
    "focus-visible:!outline-2 focus-visible:!outline-offset-2 focus-visible:!outline-[var(--ui-border-focus)]";
  const controlFocus = "focus:!outline-2 focus:!outline-offset-1 focus:!outline-[var(--ui-border-focus)]";
  // Internal rules (dividers) stay as borders; they separate regions rather than define controls.
  const divider = dark ? "!border-[#2f2222]" : "!border-[#eddedd]";

  return {
    variables: {
      colorBackground: surface,
      colorPrimary: primary,
      colorTextOnPrimaryBackground: onPrimary,
      colorForeground: ink,
      colorText: ink,
      colorTextSecondary: muted,
      colorMutedForeground: muted,
      colorDanger: danger,
      colorInput: surface,
      colorInputForeground: ink,
      borderRadius: "10px",
      fontFamily: "var(--ui-font)",
    },
    elements: {
      rootBox: "w-full",
      cardBox: "w-full shadow-none",
      card: "w-full !rounded-[14px] !bg-transparent !p-0 !shadow-none",
      header: "hidden",
      formButtonPrimary: `!min-h-11 !rounded-[10px] ${primaryFill} !shadow-none ${primaryHover} ${focusOutline}`,
      formFieldInput: `!min-h-11 !rounded-[10px] ${surfaceClass} ${inkClass} ${controlShadow} ${controlFocus}`,
      socialButtonsBlockButton: `!min-h-11 !rounded-[10px] ${surfaceClass} ${inkClass} ${controlShadow} ${hover} ${focusOutline}`,
      footer: "!bg-transparent",
      footerActionLink: `inline-flex min-h-11 items-center ${inkClass} underline underline-offset-4 ${focusOutline}`,
      avatarBox: "size-8 md:size-10",
      userButtonPopoverCard: `w-72 !rounded-[14px] ${surfaceClass} ${inkClass} ${cardShadow}`,
      userButtonPopoverMain: inkClass,
      userPreviewMainIdentifier: inkClass,
      userPreviewSecondaryIdentifier: mutedClass,
      userButtonPopoverActionButton: `!min-h-11 !rounded-[10px] ${inkClass} ${hover} ${focusOutline}`,
      userButtonPopoverActionButtonText: inkClass,
      userButtonPopoverFooter: `${divider} ${surfaceClass} ${mutedClass}`,
      userButtonPopoverFooterAction: mutedClass,
      userButtonPopoverFooterActionText: mutedClass,
      modalContent: `!rounded-[14px] ${surfaceClass} ${inkClass} ${cardShadow}`,
      userProfileRootBox: `w-[min(52rem,calc(100vw-2rem))] max-h-[min(40rem,calc(100vh-2rem))] overflow-auto !rounded-[14px] ${surfaceClass} ${inkClass} ${cardShadow}`,
      userProfilePage: `!rounded-[14px] ${surfaceClass} ${inkClass}`,
      userProfileNavbar: `${divider} ${surfaceClass}`,
      userProfileSection: `${divider} ${inkClass}`,
      userProfileSection__profile: `${divider} ${inkClass}`,
      userProfileSection__emailAddresses: `${divider} ${inkClass}`,
      userProfileSection__phoneNumbers: `${divider} ${inkClass}`,
      userProfileSection__connectedAccounts: `${divider} ${inkClass}`,
    },
  };
}

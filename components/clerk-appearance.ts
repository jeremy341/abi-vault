/* Clerk follows app/styles/tokens.css: black and white, 10px controls, 16px containers, 44px targets. */
export function getClerkAppearance(dark: boolean) {
  const surface = dark ? "#222222" : "#ffffff";
  const ink = dark ? "#ededed" : "#111111";
  const onPrimary = dark ? "#0a0a0a" : "#ffffff";
  const primary = dark ? "#ededed" : "#111111";
  const muted = dark ? "#a8a8a8" : "#525252";
  const danger = dark ? "#f2928f" : "#a8242a";

  // Surface and hairline classes. Clerk's own styles are beaten with the ! prefix.
  const surfaceClass = dark ? "!bg-[#222222]" : "!bg-[#ffffff]";
  const inkClass = dark ? "!text-[#ededed]" : "!text-[#111111]";
  const mutedClass = dark ? "!text-[#a8a8a8]" : "!text-[#525252]";
  const hover = dark ? "hover:!bg-white/10" : "hover:!bg-[#f4f4f4]";
  const primaryFill = dark
    ? "!bg-[#ededed] !text-[#0a0a0a]"
    : "!bg-[#111111] !text-white";
  const primaryHover = dark ? "hover:!bg-[#ffffff]" : "hover:!bg-[#000000]";

  const cardShadow = "!shadow-[var(--shadow-overlay)]";
  // Control edge: stronger, so inputs and social buttons are identifiable (WCAG 1.4.11).
  const controlShadow = dark
    ? "!shadow-[0_0_0_1px_#4a4a4a]"
    : "!shadow-[0_0_0_1px_#b7b7b7]";
  const focusOutline =
    "focus-visible:!outline-2 focus-visible:!outline-offset-2 focus-visible:!outline-[var(--focus-ring)]";
  const controlFocus = "focus:!outline-2 focus:!outline-offset-1 focus:!outline-[var(--focus-ring)]";
  // Internal rules (dividers) stay as borders; they separate regions rather than define controls.
  const divider = dark ? "!border-[#2e2e2e]" : "!border-[#e4e4e4]";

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
      fontFamily: "var(--font-ui)",
    },
    elements: {
      rootBox: "w-full",
      cardBox: "!w-full !max-w-full !overflow-visible !border-0 !bg-transparent !shadow-none",
      card: "!w-full !border-0 !bg-transparent !p-0 !shadow-none",
      header: "!hidden",
      formButtonPrimary: `!min-h-11 !rounded-[10px] ${primaryFill} !shadow-none ${primaryHover} ${focusOutline}`,
      formFieldInput: `!min-h-11 !rounded-[10px] ${surfaceClass} ${inkClass} ${controlShadow} ${controlFocus}`,
      socialButtonsBlockButton: `!min-h-11 !rounded-[10px] ${surfaceClass} ${inkClass} ${controlShadow} ${hover} ${focusOutline}`,
      footer: "!bg-transparent !bg-none",
      footerActionLink: `inline-flex min-h-11 items-center ${inkClass} underline underline-offset-4 ${focusOutline}`,
      avatarBox: "size-8 md:size-10",
      userButtonPopoverCard: `w-72 !rounded-[16px] ${surfaceClass} ${inkClass} ${cardShadow}`,
      userButtonPopoverMain: inkClass,
      userPreviewMainIdentifier: inkClass,
      userPreviewSecondaryIdentifier: mutedClass,
      userButtonPopoverActionButton: `!min-h-11 !rounded-[10px] ${inkClass} ${hover} ${focusOutline}`,
      userButtonPopoverActionButtonText: inkClass,
      userButtonPopoverFooter: `${divider} ${surfaceClass} ${mutedClass}`,
      userButtonPopoverFooterAction: mutedClass,
      userButtonPopoverFooterActionText: mutedClass,
      modalContent: `!rounded-[16px] ${surfaceClass} ${inkClass} ${cardShadow}`,
      userProfileRootBox: `w-[min(52rem,calc(100vw-2rem))] max-h-[min(40rem,calc(100vh-2rem))] overflow-auto !rounded-[16px] ${surfaceClass} ${inkClass} ${cardShadow}`,
      userProfilePage: `!rounded-[16px] ${surfaceClass} ${inkClass}`,
      userProfileNavbar: `${divider} ${surfaceClass}`,
      userProfileSection: `${divider} ${inkClass}`,
      userProfileSection__profile: `${divider} ${inkClass}`,
      userProfileSection__emailAddresses: `${divider} ${inkClass}`,
      userProfileSection__phoneNumbers: `${divider} ${inkClass}`,
      userProfileSection__connectedAccounts: `${divider} ${inkClass}`,
    },
  };
}

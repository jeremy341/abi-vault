# Verify the account menu and Clerk profile

Use an authorized Clerk-enabled **test** workspace and account. Do not edit security settings, send verification codes, or sign out a real user during a visual audit. Local-admin mode shows “Lokales Konto” and intentionally has no live Clerk actions.

## Desktop, light and dark

1. Open `/dashboard` at 1440 × 900. Open **Mein Konto** in the sidebar with a mouse, then with Enter or Space. The account name and email must wrap if needed; the panel should stay inside the viewport.
2. Use arrow keys to reach **Profil und Sicherheit**. Escape should close the menu and restore trigger focus. Reopen and click outside to dismiss.
3. Follow **Profil und Sicherheit** from the account menu. Clerk's actual profile dialog must stay inside the viewport, keep its close control reachable, and scroll internally on a short screen. Escape and close should return focus to **Mein Konto**. Check headings, text, buttons, focus rings, and both themes. If Clerk presents MFA or another session task, confirm the step stays available and completes through Clerk without being redirected to the dashboard early.
4. Open `/account` directly as a separate path. The protected page must show Clerk’s profile inline, not open a dialog. Open the security section, then use Browser Back and **Zur Übersicht** to leave.
5. If the test client has multiple active sessions, check that only its other active accounts appear. Only on a disposable account, verify switching updates the session and **Abmelden** ends the selected session. The account menu should announce when a session switch or sign-out is in progress. On a signed-out client, opening `/account` must lead to sign-in and return to `/account` after a successful sign-in.

## Entry screens

At 768 × 1024 portrait, 1024 × 768 landscape, 390 × 844 portrait, and 320px-wide portrait, in light and dark mode:

1. At both iPad sizes, open `/sign-in` and `/sign-up`. The mark and form should share the row; the form should keep a readable width, and longer verification steps must remain reachable by scrolling.
2. At 390 × 844 and 320px wide, open `/sign-in` and `/sign-up`. The mark should be hidden, the identity row should remain visible, safe areas should be clear, and a six-digit verification row must fit at 320px. Longer verification steps must scroll with the page.

## iPad Safari / tablet widths

At 768 × 1024 portrait and 1024 × 768 landscape, in light and dark mode:

1. Open **Mein Konto → Profil und Sicherheit**. The modal must stay within the viewport, keep its close control reachable, and scroll its body through the security controls. Check both orientations, including the short landscape height.

## iPhone Safari / narrow widths

At 320, 375, 390 and 430px in portrait. Repeat the account menu and profile checks in landscape:

1. Tap **Mehr → Mein Konto**. The actions expand inside the sheet; there must be only one dialog and no overlapping profile popover. Confirm all actions are reachable by scrolling, including with larger text.
2. Tap **Mein Konto** again to collapse. With a keyboard, expand, focus an action, press Escape, and confirm focus returns to **Mein Konto**. Escape again should dismiss **Mehr**.
3. Follow **Profil und Sicherheit** and check the real Clerk dialog's safe areas, bounded height, single scroll area, close control, profile/security navigation, input size, text wrapping, and touch targets. Verify the inline `/account` page and dashboard both scroll after returning.
4. In light and dark mode check text and control contrast. Record device/browser, viewports, and any unverified live-account paths. Use synthetic identities in shared screenshots.

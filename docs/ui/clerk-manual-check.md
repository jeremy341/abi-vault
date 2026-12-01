# Verify the account menu and Clerk profile

Use an authorized Clerk-enabled **test** workspace and account. Do not edit security settings, send verification codes, or sign out a real user during a visual audit. Local-admin mode shows “Lokales Konto” and intentionally has no live Clerk actions.

## Desktop, light and dark

1. Open `/dashboard` at 1440 × 900. Open **Mein Konto** in the sidebar with a mouse, then with Enter or Space. The account name and email must wrap if needed; the panel should stay inside the viewport.
2. Use arrow keys to reach **Profil und Sicherheit**. Escape should close the menu and restore trigger focus. Reopen and click outside to dismiss.
3. Follow **Profil und Sicherheit**. The protected `/account` page must show Clerk’s profile, not a second dialog. Open the security section. Check headings, text, buttons, focus rings, and both themes. Browser Back and **Zur Übersicht** should let you leave.
4. If the test client has multiple active sessions, check that only its other active accounts appear. Only on a disposable account, verify switching updates the session and **Abmelden** ends the selected session. On a signed-out client, opening `/account` must lead to sign-in.

## iPhone Safari / narrow widths

At 320, 375, 390 and 430px, and again in landscape:

1. Tap **Mehr → Mein Konto**. The actions expand inside the sheet; there must be only one dialog and no overlapping profile popover. Confirm all actions are reachable by scrolling, including with larger text.
2. Tap **Mein Konto** again to collapse. With a keyboard, expand, focus an action, press Escape, and confirm focus returns to **Mein Konto**. Escape again should dismiss **Mehr**.
3. Follow **Profil und Sicherheit** and check profile and security navigation, safe areas, input size, text wrapping, and touch targets. Verify scrolling works on both the profile page and the dashboard after returning.
4. In light and dark mode check text and control contrast. Record device/browser, viewports, and any unverified live-account paths. Use synthetic identities in shared screenshots.

# Verify the account menu, Clerk profile and entry screens

Use an authorized Clerk-enabled **test** instance and a disposable account for anything that sends a code, changes a setting, locks a member or signs a session out. Never test these on a real class account.

Local demo mode (`ABI_VAULT_LOCAL_MODE=true`) signs in as “Lokales Konto” and has no Clerk account. In that mode:

- The account menu shows **Lokales Konto** and works, but has no live Clerk actions.
- `/account` shows “Im lokalen Modus ist kein Clerk-Konto verbunden.” and no Clerk profile.
- `/sign-in` and `/sign-up` redirect to `/dashboard` for a plain visit. With any `?__clerk_…` query parameter they stay on the page and show Clerk’s real first sign-in step, because the configured key is a development key and Clerk’s script loads. Signing in needs a Clerk account, which the demo does not have.
- A member cannot be locked or banned in the demo, so the locked and banned screens cannot be opened there.

## What was checked, and what was not

Checked by automated tests (vitest, fake data, mocked Clerk):

- `components/auth/clerk-localization.test.ts`: the German Clerk texts for sign-in, verification, reverification and errors use “du”, not Clerk’s formal “Sie”/“Ihr”. Organization, phone, passkey, Web3, connected-account and API-key texts are not covered because those screens are hidden.
- `components/auth/AuthForm.test.tsx` and `AuthEntryPage.test.tsx`: the return path survives the sign-in/sign-up switch, a signed-in visit goes to `/dashboard`, and Clerk session tasks stay mounted.
- `app/join/[token]/page.test.tsx`: malformed, revoked, expired, used-up, unknown and class-less links show no class and no role. For a valid link the preview names the role that acceptance really grants. Older student links show **Finanzteam**, as `acceptRoleInviteLink` does.
- `components/admin/RestrictedScreen.test.tsx` and `RecheckAccess`: a timed lock shows its end and the recheck button; a banned member sees no countdown and gets sign-out only when allowed.

Checked in a headless browser in local mode, with the fake invitation token `xxxx…` (43 characters, no matching row), and with no errors in the browser console:

- `/join/<fake token>` shows “Dieser Einladungslink ist ungültig” and no class or role, at 320 × 568, 390 × 844, 820 × 1180 and 1180 × 820, light and dark. Results are in the H2 report.
- `/sign-in?__clerk_qa=1` shows the entry frame with Clerk’s first sign-in step (Apple and Google buttons, the email field, Weiter, the Registrieren link and the “Development mode” badge) at the same sizes, light and dark. Nothing past the first step was seen. Known layout point: at 320 px, “Noch kein Konto?” and “Registrieren” wrap onto separate lines. The Next.js dev badge overlaps the Weiter button in dev only.

**Not seen, in any browser, in this pass:**

1. Clerk’s sign-in steps after the first (email code, password, MFA, password reset) and the sign-up form. The first sign-in step was seen only on the development instance. The CSS in `app/styles/clerk.css` targets Clerk’s `av-clerk-*` classes and has not been checked against Clerk’s live DOM.
2. The real Clerk profile dialog (**Profil und Sicherheit**) and the inline `/account` page with a signed-in user. Their size, scrolling, safe areas and keyboard behaviour are unverified.
3. A real invitation link. Only a SHA-256 hash of each link is stored, so no working test link can be rebuilt from the local database, and the local `organization_invite_links` table had no rows. The valid-link branch is covered only by the unit test with fake rows.
4. The locked and banned screens with real data. They are covered only by unit tests with fixtures.
5. Keyboard behaviour with the software keyboard open at 320 px (the six-digit code row, scrolling to the primary button).
6. Clerk’s own German fallback: any Clerk text not listed in `clerk-localization.ts` falls back to Clerk’s default, and keys missing from Clerk’s de-DE file fall back to English. The four keys that Clerk’s de-DE file lacks are now overridden. Other English fallbacks may still appear and can only be found on a live instance.

## Entry screens (test instance, signed out)

At 320 × 568 and 390 × 844 portrait, 1024 × 768 and 1180 × 820 landscape, 768 × 1024 and 820 × 1180 portrait, in light and dark:

1. Open `/sign-in` and `/sign-up` through **Anmelden** and **Konto erstellen**. The return path must survive the switch between the two.
2. The large mark is hidden at phone width and on short landscape screens. The identity row stays visible. At 768 × 1024 and 1024 × 768 mark and form share the row, and the form keeps a readable width.
3. Follow the email-code step with the software keyboard open at 320 px. The six code boxes fit, there is no horizontal page scroll, the field does not zoom, and the primary button can be scrolled to.
4. Repeat for the password step, the “Andere Methode wählen” link and its list (“Eine andere Anmeldeart wählen”), and the password-reset step. Check the texts: “du”, plain words, no English.
5. Trigger a wrong password and a wrong code. The message must say what went wrong and what to do.

## Invitation page (`/join/<token>`, real link on the test instance)

1. Create an admin link and a Finanzteam link on the test instance. Open each one signed out. The page must say the class name and the role in plain words, and list what that role may do.
2. Open an old student link, if one exists. The page must say **Finanzteam**, because that is the role acceptance grants.
3. Use an expired, revoked or used-up link. The page must say the link is not valid and to ask an admin for a new one, without the class name.
4. Sign in with the invited account and press **Einladung annehmen**. A locked or banned account must see “Dein Zugang ist gesperrt. Frag einen Admin deiner Klasse …” and no class join.

## Profile (test instance, signed in)

Open **Profil und Sicherheit** from the account menu, and `/account` directly.

1. Dialog on iPhone portrait and iPad portrait (768 × 1024, 820 × 1180): the dialog fills the screen. The top and bottom safe areas are clear, **Schließen** is visible, and the section menu opens **Profil** and **Sicherheit**. Choosing a section closes the menu and scrolls the body.
2. Dialog on iPad landscape (1180 × 820), 1024 × 768 and desktop: the sections sit in a left pane, and the dialog stays within the viewport.
3. **Profil**: **Name und Foto** and **E-Mail-Adressen**. **Sicherheit**: **Passwort**, **Bestätigung in zwei Schritten** and **Konto dauerhaft löschen** at the bottom. Connected accounts, Web3 wallets, billing, API keys and organizations must be hidden.
4. Scroll each panel to the bottom with a long email address and larger text. The close button stays visible, the page behind does not move, and rotation keeps the dialog usable.
5. Open and cancel: name and photo, add email, change password, two-step setup, the device list and the delete confirmation. Fields use 16 px or larger text on touch, the keyboard leaves a path to **Weiter** or **Speichern**, and the delete screen explains the effect in German.
6. Check the app-code and recovery-code paths if enabled on the test instance.
7. Both themes: WCAG AA text contrast, focus rings and selected navigation. Tab stays inside the open dialog. Escape closes the innermost step first, and closing returns focus to the opener. Scrolling works again after closing.
8. `/account` on its own: the page scrolls as a document, **Zur Übersicht** works, and a signed-out visit goes to sign-in and returns to `/account`.

## Locked and banned screens (test instance, disposable member)

1. Lock the disposable member for a set time from **Personen** → **Zugang sperren** (the member’s dialog). Sign in as that member. The screen says “Dein Zugang ist gesperrt”, the end day and time in German, and the time left. **Zugang erneut prüfen** keeps the screen when the lock is still active.
2. Ban the disposable member. The screen says “Du wurdest gebannt”, shows no countdown, and points to a class admin. Sign-out is offered only when the account allows it.
3. Lift the lock or ban from the admin side. **Zugang erneut prüfen** must then open the app.

## iPhone and narrow widths

At 320, 375, 390 and 430 px portrait, and in landscape:

1. Tap the account menu at the foot of the sidebar and then **Profil und Sicherheit**. There must be one dialog only, and every item reachable by scrolling, including with larger text.
2. With a keyboard: open the menu, press Escape, and confirm focus returns to the account trigger.
3. Repeat the profile checks above.

## Where the CSS lives

- `app/styles/clerk.css`: dialog size. Phone and iPad portrait use a full-height sheet (`max-width: 56rem`, `max-width: 70rem` in portrait, and `max-width: 62rem` with `max-height: 34rem`). iPad landscape and desktop keep the two-pane layout. Touch targets are 44 px for coarse pointers and below 48 rem wide.
- `components/clerk-theme-provider.tsx`: visual-viewport height for the open profile, and the accessible names for Clerk’s unlabelled controls.
- `components/clerk-appearance.ts`: hides billing, API-key, connected-account, Web3 and enterprise sections.
- `components/auth/clerk-localization.ts`: German texts; “du” throughout.

## Record

For each check, note the device or browser, the viewport, the theme, and whether you used a live Clerk account. Use synthetic identities in shared screenshots.

## Known gaps

- A “System” theme choice needs a change to the root layout’s first-paint script. It is not built.
- Clerk’s dashboard settings (phone codes, passkeys, connected accounts, self-deletion) are not controlled by this code. Check them on the test instance and turn off what the class does not use.

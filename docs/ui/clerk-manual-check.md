# Clerk surfaces: manual verification

Use only a browser session that is already signed in to an authorized Clerk account in the Clerk-enabled environment. Do not start a sign-in flow, create an account, request a verification code, change organization membership, edit profile data, change security settings, or sign out. If no signed-in session is already available, mark the check unverified and stop. The local-admin audit run uses local mode and does not create or sign in to a Clerk account.

The checked-in shell renders Clerk's `UserButton` on desktop and inside the phone “Mehr” sheet. The app does not currently render `OrganizationSwitcher`, `OrganizationProfile`, `OrganizationList`, or `CreateOrganization` directly. If an organization control appears for the signed-in account, follow the optional organization steps below.

## Desktop — 1440 × 900

Repeat all steps once in light theme and once in dark theme.

1. Open `/dashboard` in the existing signed-in Clerk-enabled environment. Confirm the dashboard is signed in and the shell footer shows the account avatar next to “Konto”.
2. Set the theme with the shell theme toggle. Reload the page and confirm the selected theme remains active.
3. Activate the account avatar with the mouse, then repeat with the keyboard: Tab to the avatar and press Enter or Space. Check that the UserButton popover is positioned within the viewport, has readable text and visible focus, and does not shift the page or cause horizontal scrolling.
4. Use Tab and Shift+Tab through the popover. Press Escape. Confirm the popover closes and focus returns to the avatar.
5. Reopen the popover and select **“Konto verwalten”**. Confirm the profile surface opens with its navigation and content visible, an accessible heading, and no clipped controls.
6. Visit the profile section, then the **“Sicherheit”** section. Check headings, labels, buttons, password/security rows, loading or error feedback if present, internal scrolling, contrast, and focus indicators. Do not change any values or activate account recovery, password change, disconnect, or removal actions.
7. Press Escape and confirm the profile surface closes and focus returns to the account avatar. If Escape is not supported by Clerk's current profile presentation, use its visible close control and record the observed behavior.
8. Repeat steps 3–7 in the other theme. Check the popover, modal surface, separators, muted text, controls, and focus ring against the dark or light surface.

## Phone — 390 × 844

Repeat all steps in light theme and dark theme, using a real phone or a browser viewport with touch emulation.

1. Open `/dashboard` in the existing signed-in Clerk-enabled environment and set the theme with the app's theme toggle.
2. Tap **“Mehr”** in the bottom navigation. Confirm the sheet fits the phone viewport, its links and footer remain reachable, and opening it does not leave the page horizontally scrollable.
3. In the sheet footer, tap the account avatar. Check the UserButton popover fits the viewport and is not clipped behind the sheet, bottom navigation, or safe area.
4. Tap **“Konto verwalten”**. Check that the profile surface uses the available width, scrolls internally when needed, keeps its close control and navigation reachable, and does not clip the profile or security content. Inputs should render at 16px or larger and primary touch targets should be at least 44 × 44px.
5. Visit **“Sicherheit”** and inspect the same labels, contrast, focus, and scroll behavior as on desktop. Do not change values or activate destructive/account actions.
6. Close the profile surface and confirm the account menu or “Mehr” sheet returns to the expected prior state. If focus is visible, confirm it returns to the control that opened the layer.
7. Repeat steps 2–6 in the other theme.

## Optional organization controls

If an organization switcher or organization management view is present for the existing account, inspect it in both themes at 1440 × 900 and 390 × 844. Open the switcher, check its accessible name and keyboard focus, and close with Escape. If **“Konto verwalten”** exposes an organization area, verify its heading, member/role labels, scrolling, and touch targets without switching organizations, inviting members, or changing roles. Record “not present” when the signed-in account has no organization control.

## Record the result

For each viewport and theme, record whether the popover/profile/security surfaces opened and closed, focus moved and returned, Escape behaved as expected, the page stayed within the viewport, text and controls had sufficient contrast, and the phone layout kept actions reachable. Attach screenshots only to the project’s approved internal review channel; do not capture secrets, recovery codes, or personal account details.

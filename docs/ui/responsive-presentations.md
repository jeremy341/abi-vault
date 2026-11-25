# Responsive Presentation Contract

This file records responsive acceptance rules for the rebuilt finance surfaces. The locked product direction and token contract are in [`../planning/redesign-plan.md`](../planning/redesign-plan.md). `app/globals.css` is the source of truth for global values; page-specific composition remains local to each surface.

## Shared shell and type

- Desktop shell uses the 256px sidebar and 56px topbar tokens.
- Body text is 14px / 20px. Financial amounts use tabular numerals and remain aligned at every width.
- Shared controls target at least 44×44px. Dense desktop-only table rows may be shorter only when they are not the sole touch target and remain operable on touch devices.
- The global stylesheet keeps form text at 16px or larger at widths up to 767px to prevent focus zoom on mobile Safari.

## Narrow-screen behavior

- Reflow summaries and filter groups into a clear single-column order when space is constrained.
- Prefer labeled stacked rows/cards for dense transaction, receipt, and member data when that is clearer than a table. If a table remains, keep its headers available and contain horizontal scrolling within the table region rather than the whole page.
- Keep primary actions visible, avoid truncating financial values or German labels, and ensure dialogs/sheets fit within the viewport with reachable actions.
- Keep navigation, filters, state labels, and page actions consistent across surfaces; do not remove essential content to imitate desktop density.

## Verification status

No browser visual check was done. The 375px layout and contrast checks, including dark mode, remain pending. Before visual acceptance, inspect all ten surfaces at 375px in light and dark mode, then check representative tablet and desktop widths for overflow, hierarchy, touch targets, focus, and table usability. Record findings in [`design-mismatches.md`](./design-mismatches.md).

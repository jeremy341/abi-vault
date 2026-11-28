# Responsive Presentation Contract

This file records responsive acceptance rules for the Orchard-styled finance surfaces. The visual direction is locked in the [Orchard redesign specification](../superpowers/specs/2026-11-25-orchard-visual-redesign-design.md). The shared token mapping lives in [`app/orchard-theme.css`](../../app/orchard-theme.css), with ledger-specific aliases in [`app/ledger-tokens.css`](../../app/ledger-tokens.css). Page composition stays local to each surface.

## Shared shell and type

- On roomy screens, use the inset rounded workspace rail beside the page banner, route-local view tabs, toolbar, wide main panel and distinct supporting rail. Stack the rail after the main task content on phones.
- Body text remains readable at 14px / 20px. Financial figures use tabular numerals and the mono face where stable digit widths help scanning.
- Shared controls target at least 44×44px. Dense desktop rows may be shorter only when they are not the sole touch target and remain operable on touch devices.
- Keep form text at 16px or larger at widths up to 767px to prevent focus zoom on mobile Safari.

## Narrow-screen behavior

- At 375px, the page must not scroll horizontally. Reflow summaries, route-local tabs, actions and filter groups into a clear single-column order when space is constrained.
- Prefer labeled stacked rows for dense transaction, receipt and period data when that is clearer than a table. If a table remains, preserve its headers and contain any necessary horizontal scrolling inside the table region.
- Keep primary actions visible, financial values intact, German labels readable and dialogs or sheets within the viewport with reachable actions.
- Belege and Zeiträume retain their receipt and accounting cues: warm rounded surfaces, mono amounts where useful, quiet dotted leaders and double rules. These details must not obscure labels or totals.
- Keep navigation, filters, state labels and page actions consistent; do not remove essential content to imitate desktop density.

## Verification status

No browser visual check has been done. The 375px layout and contrast checks, including dark mode, remain pending. Before visual acceptance, inspect the current finance surfaces at 375px in light and dark mode, then check representative tablet and desktop widths for overflow, hierarchy, touch targets, focus and table usability. Record findings in [`design-mismatches.md`](./design-mismatches.md).

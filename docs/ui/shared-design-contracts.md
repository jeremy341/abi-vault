# Abi Vault UI — Shared Design Contracts

The locked design specification is [`../planning/redesign-plan.md`](../planning/redesign-plan.md). `app/globals.css` owns the shared values and global hooks described here. Page modules consume the contract; they do not redefine the visual system.

## Direction

Use Orchard’s warm neutral language: blush app ground, near-white surfaces, warm ink, rose rules and a rose-red action scale. Borders are soft box-shadow hairlines; radii are 10px controls, 14px cards, 18px panels, 22px widgets and 28px sheets, with full-radius pills for badges. The desktop workbench is an inset rounded rail beside a banner-led page with a wide main panel and a supporting rail. Apply semantic green/amber/red only to real financial direction and review state, never as decoration.

## Stable `--ui-*` contract

Keep every existing token name stable across light and dark themes. The `--ui-canvas` and `--ui-surface` aliases map through `--canvas` and `--surface` to `--background` and `--card` in both themes.

| Contract | Tokens |
| --- | --- |
| Typography and foreground | `--ui-font`, `--ui-mono-font`, `--ui-ink`, `--ui-muted-ink`, `--ui-section-title-size`, `--ui-table-header-size`, `--ui-table-row-size`, `--ui-meta-size` |
| Canvas, surfaces, and borders | `--ui-canvas`, `--ui-surface`, `--ui-surface-muted`, `--ui-surface-control-muted`, `--ui-border`, `--ui-border-subtle`, `--ui-border-focus`, `--ui-table-border` |
| Radius, spacing, and density | `--ui-card-radius`, `--ui-control-radius`, `--ui-badge-radius`, `--ui-control-height`, `--ui-page-gap`, `--ui-card-gap`, `--ui-compact-gap`, `--ui-page-max`, `--ui-page-padding-inline`, `--ui-page-padding-bottom`, `--ui-fixed-table-rows`, `--ui-receipt-table-rows`, `--ui-badge-padding-inline`, `--ui-badge-padding-block` |
| Shadows and review overlay | `--ui-card-shadow`, `--ui-dashboard-panel-shadow`, `--ui-data-shadow`, `--ui-modal-shadow`, `--ui-review-dialog-shadow`, `--ui-review-overlay` |
| Focus and semantic state | `--ui-ring`, `--ui-positive`, `--ui-positive-soft`, `--ui-positive-strong`, `--ui-positive-border`, `--ui-negative`, `--ui-negative-soft`, `--ui-negative-strong`, `--ui-negative-border`, `--ui-warning`, `--ui-warning-soft`, `--ui-warning-strong`, `--ui-warning-border`, `--ui-tone`, `--ui-tone-soft` |

Current fixed values include `--ui-control-height: 2.75rem` (44px), `--ui-page-gap: 1.5rem`, `--ui-card-gap: 1.5rem`, and `--ui-compact-gap: 0.75rem`. Wide-screen page-container adjustments remain in `app/globals.css`; do not duplicate them in local contracts.

## Motion and interaction

Orchard motion uses `--dur-fast: 140ms`, `--dur-base: 220ms`, `--ease-out: cubic-bezier(.32,.72,0,1)` and the spring tokens in `app/orchard-theme.css`. Motion gives feedback for discrete navigation and press states only. Disable it under `prefers-reduced-motion` and avoid ambient loops.

Use `.ui-focus-ring` for shared visible focus, `.ui-motion-safe` for reduced-motion-safe animation hooks, `.ui-data-table` for the shared data shadow, and `.ui-tabular` for aligned numeric data. Honor `prefers-reduced-motion`; do not use color as the sole state indicator. All touch targets must be at least 44×44px.

## Accessibility and verification

Meet WCAG AA contrast: 4.5:1 for normal text and 3:1 for large text and meaningful UI boundaries. Preserve labels, keyboard access, semantic structure, visible focus, and chart/table alternatives. No browser visual check was done; 375px layout/contrast and dark-mode rendering remain unverified. See [`design-mismatches.md`](./design-mismatches.md) before claiming visual acceptance.

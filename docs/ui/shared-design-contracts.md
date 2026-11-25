# Abi Vault UI — Shared Design Contracts

The locked design specification is [`../planning/redesign-plan.md`](../planning/redesign-plan.md). `app/globals.css` owns the shared values and global hooks described here. Page modules consume the contract; they do not redefine the visual system.

## Direction

Use Egg’s monochrome neutral language, crisp box-shadow borders, 4/6/8px core radii, 256px desktop sidebar, 56px topbar, and 14px/20px body type. Reserve 12px for sheets and use the dedicated pill token for badges. Apply semantic color only to functional states, focus, links, and data differentiation.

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

Egg motion tokens are `--dur-press: 100ms`, `--dur-fast: 150ms`, `--dur-base: 200ms`, `--dur-enter: 220ms`, `--dur-slow: 280ms`, `--stagger-step: 35ms`, `--ease-swift`, `--ease-snappy`, `--ease-move`, and `--ease-sheet`. Keep interaction transitions at or below 280ms and avoid decorative motion.

Use `.ui-focus-ring` for shared visible focus, `.ui-motion-safe` for reduced-motion-safe animation hooks, `.ui-data-table` for the shared data shadow, and `.ui-tabular` for aligned numeric data. Honor `prefers-reduced-motion`; do not use color as the sole state indicator. All touch targets must be at least 44×44px.

## Accessibility and verification

Meet WCAG AA contrast: 4.5:1 for normal text and 3:1 for large text and meaningful UI boundaries. Preserve labels, keyboard access, semantic structure, visible focus, and chart/table alternatives. No browser visual check was done; 375px layout/contrast and dark-mode rendering remain unverified. See [`design-mismatches.md`](./design-mismatches.md) before claiming visual acceptance.

# Abi Vault Redesign — Locked Design Specification

This document is the source of truth for the redesign. Documentation is in English; product surfaces and user-facing labels use the German terms below. `app/globals.css` is the implementation source for shared tokens and global selectors. Keep the visual system stable across all finance surfaces.

## Status and rollout

The five Haiku agents have rebuilt the listed surfaces. No browser visual check was done. Treat the implementation as visually unverified: layout and contrast at 375px, dark mode, and cross-surface consistency still need browser verification. Source-level token alignment is not visual acceptance.

Work ships on two separate trains:

1. **Redesign train:** shell, typography, surfaces, responsive composition, accessibility, and motion. It must not depend on bank data or alter manual finance behavior.
2. **Bank feature train:** optional bank connections using Enable Banking, gated behind `ABI_VAULT_BANK_DATA_ENABLED`. Keep it isolated from the redesign and from the manual finance baseline; bank data must remain unavailable when the gate is off.

## Locked visual direction

- Port Egg’s quiet, monochrome system: neutral canvas, ink, surfaces, and rules. Use color only for functional states, links, focus, and data that needs differentiation; never as decoration alone.
- Prefer crisp `box-shadow` border tokens over heavy elevation. Reserve deeper shadows for menus, dialogs, and overlays.
- Core corner radii are 4px, 6px, and 8px. The existing 12px radius is reserved for sheets; pill badges keep their dedicated pill token.
- Desktop shell: 256px sidebar and 56px topbar, using `--sidebar-width` and `--topbar-height` from `app/globals.css`.
- Body typography is 14px / 20px with tabular numerals for financial values. The global stylesheet implements this as `0.875rem` and `1.25rem`.
- Use the Egg duration and easing tokens below. Interactive transitions stay at or below 280ms; avoid decorative motion. Honor `prefers-reduced-motion` by removing nonessential animation and transitions.
- Meet WCAG 2.2 AA contrast and interaction expectations. Interactive targets are at least 44×44 CSS px. Do not rely on color alone to communicate financial or review status.

## Stable `--ui-*` token contract

Names are public styling contracts. Consume and extend their mappings in `app/globals.css`; do not rename, remove, or redefine them locally in page modules. Light and dark themes must map the same names. The existing canvas/surface aliases map to `--background` and `--card` in both themes.

| Role | Stable tokens |
| --- | --- |
| Typography and foreground | `--ui-font`, `--ui-mono-font`, `--ui-ink`, `--ui-muted-ink`, `--ui-section-title-size`, `--ui-table-header-size`, `--ui-table-row-size`, `--ui-meta-size` |
| Canvas, surfaces, and rules | `--ui-canvas`, `--ui-surface`, `--ui-surface-muted`, `--ui-surface-control-muted`, `--ui-border`, `--ui-border-subtle`, `--ui-border-focus`, `--ui-table-border` |
| Shape, spacing, and density | `--ui-card-radius`, `--ui-control-radius`, `--ui-badge-radius`, `--ui-control-height`, `--ui-page-gap`, `--ui-card-gap`, `--ui-compact-gap`, `--ui-page-max`, `--ui-page-padding-inline`, `--ui-page-padding-bottom`, `--ui-fixed-table-rows`, `--ui-receipt-table-rows`, `--ui-badge-padding-inline`, `--ui-badge-padding-block` |
| Elevation and review overlay | `--ui-card-shadow`, `--ui-dashboard-panel-shadow`, `--ui-data-shadow`, `--ui-modal-shadow`, `--ui-review-dialog-shadow`, `--ui-review-overlay` |
| Focus and status | `--ui-ring`, `--ui-positive`, `--ui-positive-soft`, `--ui-positive-strong`, `--ui-positive-border`, `--ui-negative`, `--ui-negative-soft`, `--ui-negative-strong`, `--ui-negative-border`, `--ui-warning`, `--ui-warning-soft`, `--ui-warning-strong`, `--ui-warning-border`, `--ui-tone`, `--ui-tone-soft` |

The current control-height token is 2.75rem (44px). The desktop shell tokens are 256px and 56px; the body is 14px / 20px. Egg motion tokens are `--dur-press` (100ms), `--dur-fast` (150ms), `--dur-base` (200ms), `--dur-enter` (220ms), `--dur-slow` (280ms), `--stagger-step` (35ms), `--ease-swift`, `--ease-snappy`, `--ease-move`, and `--ease-sheet`. Existing shared hooks include `.ui-focus-ring` and `.ui-motion-safe`.

## Surface briefs

- **Übersicht:** Make the class’s available funds and recent movement immediately legible. Prioritize a small number of useful summaries, recent transactions, and actionable goal/review signals; avoid a wall of interchangeable KPI cards.
- **Transaktionen:** Present a trustworthy, searchable ledger with clear date, purpose, category, amount, and status hierarchy. Align amounts, distinguish income/expense semantically, and keep filtering, pagination, and row actions predictable.
- **Belege:** Center capture, review, and transaction matching. Make review state, assigned transaction, date, amount, and next action scannable; keep upload and reconciliation flows explicit.
- **Kassen:** Show each manual class cash register/account and balance as a coherent unit, with recent activity and clear add/edit actions. Keep account management distinct from the transaction ledger.
- **Ziele:** Show progress against a named target and deadline, with an understandable remaining amount and contribution action. Charts are supporting evidence, not the only way to read progress.
- **Berichte:** Organize totals and comparisons around the selected period. Pair charts with labels or tabular summaries, and preserve clear income, expense, and balance meaning.
- **Personen:** Support member accountability with readable people/status lists and clear contribution or responsibility context. Roles and actions must be explicit and keyboard reachable.
- **Einstellungen:** Group class, access, and preference controls by task. Use clear labels, help text where needed, and confirmation for consequential changes.
- **Zeiträume:** Make the active period and date boundaries obvious. Show period state and its effect on reporting and transaction review before users change or close a period.
- **Bankverbindungen:** This is optional and feature-gated, never a prerequisite for manual finance. When enabled, make provider connection, consent, connection/sync state, errors, and disconnect actions understandable; do not imply bank data is available when the gate is off.

## Accessibility rules

- Meet WCAG 2.2 AA: at least 4.5:1 contrast for normal text, 3:1 for large text and meaningful UI boundaries, plus visible focus and adequate target size.
- Every action works by keyboard and has a semantic element, accessible name, and visible focus. Manage dialog focus, Escape behavior, and focus return.
- Keep controls and important labels at least 44×44 CSS px on touch surfaces. Status, selection, and chart meaning must include text, shape, or another non-color cue.
- Preserve logical heading order, explicit form labels, announced validation/errors, and accessible names for icon-only controls. Respect reduced motion.
- Charts need a text or tabular equivalent; data tables need meaningful headers and a usable narrow-screen presentation.

## Acceptance gate

Before calling the redesign visually accepted, inspect the rendered product in a browser in light and dark mode, including 375px width. Verify no clipped content or document-level horizontal overflow, readable tables and forms, contrast, keyboard focus, and touch targets. Record evidence in `docs/ui/current-design-audit.md`; keep gaps open in `docs/ui/design-mismatches.md` until checked.

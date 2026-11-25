# Orchard Redesign: Open Verification

The locked direction is in the [Orchard redesign specification](../superpowers/specs/2026-11-25-orchard-visual-redesign-design.md). No browser visual check has been done, so no rendered mismatch is confirmed or cleared by this document. Source changes and a TypeScript check do not establish visual acceptance.

## Open checks

| Check | Status | Acceptance evidence |
| --- | --- | --- |
| Layout at 375px | Pending | Finance surfaces remain legible and operable without clipping or document-level horizontal overflow. |
| Orchard light and dark themes | Pending | Surfaces, borders, controls, focus, charts and dialogs have readable contrast and no light-theme leakage. |
| WCAG AA contrast | Pending | Normal text meets 4.5:1; large text and meaningful UI boundaries meet 3:1 in both themes. |
| Touch and keyboard access | Pending | Targets are at least 44×44px; actions are keyboard reachable with visible focus. |
| Reduced motion | Pending | Nonessential animation and transitions are suppressed when requested. |
| Belege and Zeiträume ledger details | Pending | Receipt labels, mono amounts, dotted leaders, double rules and totals remain readable and fit at phone width. |

Do not mark a check complete from CSS inspection alone. Record the route, viewport, theme, observed result and browser evidence before closing a finding.

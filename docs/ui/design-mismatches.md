# Abi Vault UI — Open Redesign Verification

The locked requirements are in [`../planning/redesign-plan.md`](../planning/redesign-plan.md). No browser visual check has been done, so no rendered mismatch is confirmed or cleared by this document.

## Open checks

| Check | Status | Acceptance evidence |
| --- | --- | --- |
| Layout at 375px | Pending | All ten surfaces remain legible and operable without clipping or document-level horizontal overflow. |
| Dark mode | Pending | Surfaces, borders, controls, focus, charts, and dialogs have readable contrast and no light-theme leakage. |
| WCAG AA contrast | Pending | Normal text meets 4.5:1; large text and meaningful UI boundaries meet 3:1. |
| Touch and keyboard access | Pending | Targets are at least 44×44px; all actions are keyboard reachable with visible focus. |
| Reduced motion | Pending | Nonessential animation and transitions are suppressed when requested. |

Do not mark a check complete from CSS inspection alone. Record the route, viewport/theme, observed result, and browser evidence before closing a finding.

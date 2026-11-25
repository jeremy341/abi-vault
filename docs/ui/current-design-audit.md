# Abi Vault UI — Redesign Audit Snapshot

Updated 2026-11-25. The locked visual source of truth is [`../planning/redesign-plan.md`](../planning/redesign-plan.md); shared implementation tokens are in `app/globals.css`.

## Current status

- The five Haiku agents rebuilt the Übersicht, Transaktionen, Belege, Kassen, Ziele, Berichte, Personen, Einstellungen, Zeiträume, and Bankverbindungen surfaces.
- No browser visual check was done. This is a source-and-documentation status note, not a visual audit or a claim of WCAG conformance.
- Layout and contrast at 375px, dark mode, and rendered consistency between surfaces remain unverified.

## Source-confirmed foundation

`app/globals.css` defines the Egg neutral ramp, border-shadow vocabulary, 4/6/8px core radii, 12px sheet radius, 256px sidebar, 56px topbar, 14px/20px body text, 44px shared control height, shared `--ui-*` tokens, dark-theme mappings, and reduced-motion hooks.

These declarations confirm the styling contract only. They do not prove that every rebuilt page consumes it consistently or that rendered contrast and responsive layout pass acceptance.

## Required visual audit

1. Review every listed surface at 375px in light and dark mode.
2. Check clipping, page-level horizontal overflow, dense tables, forms, and dialogs.
3. Measure text and meaningful control-boundary contrast against WCAG AA.
4. Check keyboard navigation, visible focus, reduced motion, and 44×44px touch targets.
5. Update [`design-mismatches.md`](./design-mismatches.md) only with observed findings and verification evidence.

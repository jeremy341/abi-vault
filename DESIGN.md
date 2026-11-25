# Abi Vault design system

<!-- impeccable:design-schema 1 -->

## World

Hack Club Orchard's warm workspace language, adapted to a German school-committee finance workspace. Product truth, roles, routes and bookkeeping actions remain Abi Vault's own; no Orchard code, logos, copy or project data are used.

## Colour

- Light: blush app ground `#f7eeee`, near-white surfaces `#fffafa`, raised `#fffbfb`, warm ink `#302627`, rose rules `#eddedd`, rose-red actions `#df3047` with hover `#cf193a` and deep text `#ad2c3a`.
- Dark: brown-black ground `#180c0d`, surfaces `#1c1111`/`#241919`, warm borders `#2f2222`, ink `#f2ecec`, rose `#eb4b58`.
- Semantic green, amber and red are reserved for financial direction, review state and errors. Colour never carries meaning alone; every status has a word or glyph.

## Type

Plus Jakarta Sans for UI (variable weights 200–800) and JetBrains Mono for money, IDs and ledger slips, both self-hosted through `next/font`. Money uses tabular figures. German labels stay at readable sizes with 44px touch targets.

## Shape and material

Radii: 10px controls, 14px cards, 18px panels, 22px widgets, 28px sheets, full-radius pills. Borders are soft box-shadow hairlines; layered shadows use tinted warm/black values. A subtle fixed grain sits behind content and disappears under reduced motion. Glass is reserved for menus and overlays, with a solid fallback.

## Motion

Orchard easings (`--ease-out: cubic-bezier(.32,.72,0,1)`), 140ms fast and 220ms base durations, plus snap/press springs for discrete navigation and press feedback. All motion collapses under `prefers-reduced-motion`; no ambient loops.

## Composition

- Desktop: inset rounded workspace rail with Abi 2026 selector, search, grouped navigation, active rose pill and account/theme controls at the foot.
- Page: banner with title, real context and one primary action; route-local segmented view tabs; toolbar holding existing search/filters; wide main panel with a distinct supporting rail.
- Tablet: icon rail. Phone: topbar, five-item dock and Mehr sheet; content stacks in task order with no document-level horizontal scroll at 375px.

## Sources

Locked direction: `docs/superpowers/specs/2026-11-25-orchard-visual-redesign-design.md`. Token source: `app/orchard-theme.css`, adapted from Hack Club Orchard commit `cf422b3c4790a85bc3cd4b449ecfb60d44b45ef4`. Product truth: `PRODUCT.md`.

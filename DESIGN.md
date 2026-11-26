# Abi Vault design system

<!-- impeccable:design-schema 1 -->

## World

An open, calm finance workspace for a school graduation committee. It follows the
Hack Club Orchard UI rules and borrows its page composition from Hindsight
(hindsight.mixidthesilly.dev): a plain page that scrolls, few controls above the
content, flat blocks with room around them, and one dark block per screen for the
number that matters. All CSS and components are our own. Orchard is AGPL-3.0 and
this repository is MIT, so none of its source, name, logos or copy is used.

## Rules

1. One way to do each thing. Every need maps to one kit component. Screens never restyle kit classes locally.
2. The page scrolls. Nothing is stretched or locked to the viewport height.
3. One title per screen. No topbar, no banner box, no repeated heading.
4. No cards inside cards. Blocks have no outline and no shadow.
5. At most one hero block per screen, and one primary button in the page header.
6. Colour means something. Green, amber and red are only for money direction, review state and errors, always with a word.
7. Every word earns its place. If a line changes nothing the reader does or knows, cut it.
8. Never show a control or a figure that is not real.

## Files

| File | Holds |
| --- | --- |
| `app/styles/tokens.css` | Colour, radii, type, control sizes, motion |
| `app/styles/kit.css` | Page, hero, card, list, buttons, forms, tabs, status |
| `app/styles/shell.css` | Sidebar, tablet rail, phone dock |
| `app/styles/overlays.css` | Dialog, bottom sheet, menu, popover |
| `app/styles/patterns.css` | Layouts only some screens need |
| `app/styles/entry.css` | Welcome, sign-in, invitation |
| `components/kit/` | The React kit |

## Colour

- Light: white page, `#f4f4f4` blocks, `#111` ink and primary, `#e4e4e4` rules. Hero `#111`.
- Dark: only values from the Orchard docs scale. `#0a0a0a` page, `#1a1a1a` blocks, `#222` raised and hero, `#242424` page borders, `#2e2e2e` rules inside blocks, `#333` rings, `#ededed` ink and primary. The hero lifts one step instead of inverting.

## Type

Plus Jakarta Sans, weights 450, 550 and 650. Body 15px. Page title 40px (32px on phone) at 550.
Hero figure up to 68px and never wraps: it scales with its column. Money always uses tabular figures.
Use `formatEuro` from `lib/ledger/format.ts`.

## Space and shape

4px grid. Page padding 40px, 16px between blocks, 24px inside them. Radii: 8px tiles, 10px controls,
16px blocks, 24px dialogs. Continuous corners where `corner-shape` is supported.

## Touch

Controls are 32 to 44px with a pointer. Under `pointer: coarse` every target is at least 44px and inputs
are 16px, so iOS does not zoom on focus.

## Kit

| Need | Use |
| --- | --- |
| Screen | `Page` (eyebrow, title, description, actions) |
| The number that matters | `Hero` with up to four facts, optional `Ratio` |
| Group of content | `Card`; a titled stretch of page: `Section` |
| Rows | `List` and `Row` (link, button, or button plus actions) |
| Ranked amounts | `Bars` |
| Side-by-side figures | `Metrics` and `Metric` |
| One of a few | `Tabs` |
| State | `Status` (dot plus word), `Badge` |
| Nothing here | `EmptyState`, with the action that fixes it |
| Form | `Field` with `.ui-input` |
| Dialog | `Dialog`, `ModalHeader`, `ModalBody`, `ModalFooter` (a bottom sheet on phone) |

## Shell

Desktop: 240px sidebar with the name, two plain link groups, account and theme at the foot.
Tablet: 80px icon rail. Phone: floating five-item dock with a "Mehr" sheet and no topbar.

## Motion

Named curves in `tokens.css`. Press scales controls, dialogs pop or slide, menus drop in.
Everything collapses under `prefers-reduced-motion`.

## Sources

Product truth: `PRODUCT.md`. Orchard reference: `apps/frontend/DESIGN.md` in hackclub/orchard at commit `d703343`.

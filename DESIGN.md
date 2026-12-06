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
9. Say each fact once. A hero fact, panel or link never repeats what the same screen or the navigation already shows.
10. Anything that grows (transactions, receipts, goals, people) is a list in one card, not a grid of tiles.
11. Only states that need action get a coloured dot. Settled states are plain faint text.
12. A figure only sits under a heading it belongs to: one register's balance gets that register's totals.
13. No browser-default controls: no `<select>`, no date input, no spinner. Use the kit's.

## Files

| File | Holds |
| --- | --- |
| `app/styles/tokens.css` | Colour, radii, type, control sizes, motion |
| `app/styles/kit.css` | Page, hero, card, list, buttons, forms, tabs, status |
| `app/styles/shell.css` | Sidebar and rail, phone dock, quick search, hidden amounts |
| `components/shell/` | Quick search, display preferences, hidden amounts |
| `app/styles/overlays.css` | Dialog, bottom sheet, menu, popover |
| `app/styles/patterns.css` | Layouts only some screens need |
| `app/styles/controls.css` | Dropdowns, date field, calendar, stepper, checkbox |
| `app/styles/charts.css` | Chart colours and tooltips |
| `components/charts/` | Bklit UI chart sources (MIT). Kept as published, except German date and number formats |
| `app/styles/entry.css` | Sign-in, sign-up, invitation, locked and banned screen |
| `app/styles/landing.css` | The public start page |
| `components/kit/` | The React kit |
| `components/landing/` | The wave edge of the start page |
| `components/AbiMark.tsx` | The logo |

## Start page

The front door, not a sales page: one screen with the name, a two-weight headline, one line of text,
the way in (`welcomeLinksFor`: Anmelden and Registrieren, or Zur Übersicht when signed in) and the
logo drawn large. Nothing sits below it.

- Black in both themes, with a faint drifting wave along the bottom edge. It has no theme switch,
  because the switch would change nothing on this screen.
- It fits without scrolling on laptop, iPad and phone. On short phones the logo shrinks, and in very
  short windows it moves beside the text. It is hidden only where a window is both short and narrow.
- Its styles are scoped to `.landing` and `landing-*`. `entry.css` is shared with sign-in.
- All movement stops under `prefers-reduced-motion`.
- Layout ideas come from Orchard, Hindsight and the owner's Parallax and MIRA sites; the code and
  artwork are our own.

## Locked and banned

`components/admin/RestrictedScreen.tsx` replaces the whole app. Top to bottom: a "Gesperrt" (warning)
or "Gebannt" (danger) badge, the title and what it means, for a lock the dark block with the end date
and the time left, the reason, who to ask, and the actions.

- A ban has no end date, so it has no dark block.
- The reason is typed by an administrator. It keeps line breaks and wraps even without spaces.
- "Erneut prüfen" asks the server again. A timed lock ends on its own, but an open page does not notice.
  If access is still blocked, the screen says when it checked.

## Logo

An A that keeps a coin: two round-ended legs, with a coin standing where the crossbar would be.

- In the app use `AbiMark`. It sits on a rounded square in the primary colour, so it follows the theme
  and the black bands. `bare` draws the letter alone, as on the start page.
- Outside the app use `public/logo.svg`. `app/icon.svg` is drawn for browser tabs, with thinner legs and
  a smaller coin so they stay apart at 16px, and swaps colours on dark tabs. `app/favicon.ico` is
  rendered from it.
- The shapes exist in those three source files. Change them together and re-render the `.ico`: open
  `app/icon.svg` in a browser in the light colour scheme with a transparent background, capture it
  separately at 16, 32, 48 and 256px (do not downscale one capture), and pack the four into the `.ico`.

## Colour

- Light: white page, `#f4f4f4` blocks, `#111` ink and primary, `#e4e4e4` rules. Hero `#111`.
- Dark: only values from the Orchard docs scale. `#0a0a0a` page, `#1a1a1a` blocks, `#222` raised and hero, `#242424` page borders, `#2e2e2e` rules inside blocks, `#333` rings, `#ededed` ink and primary. The hero lifts one step instead of inverting.
- One exception in dark: faint text is `#8c8c8c`, a step lighter, because `#888` measured 4.49:1 on the `#222` calendar popup, below the AA minimum of 4.5:1. Do not change it back.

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
| Screen | `Page` (title, actions; eyebrow only when it adds something, such as the date; section tabs come by themselves) |
| The number that matters | `Hero` with two facts (four on Berichte), optional `Ratio` or `Meter` |
| Group of content | `Card`; a titled stretch of page: `Section` |
| Rows | `List` and `Row` (link, button, or button plus actions) |
| A dated row | `Row` with `DateMark` as its leading mark |
| Ranked amounts | `Bars` |
| A goal | `GoalLine` |
| Side-by-side figures | `Metrics` and `Metric`, set on the page without boxes |
| One of a few | `Tabs` |
| State | `Status` (dot plus word), `Badge` |
| Nothing here | `EmptyState`, with the action that fixes it |
| Form | `Field` with `.ui-input`; its error: `FormError` |
| One of a short list | `Select` |
| One of a long list | `SearchSelect` (type to narrow) |
| A date | `DateField` (typed as TT.MM.JJJJ or picked; value is yyyy-mm-dd) |
| Counting whole things | `Stepper`. Not inside `Field`: a label around buttons presses the first one |
| Dialog | `Dialog`, `ModalHeader`, `ModalBody`, `ModalFooter` (a bottom sheet on phone) |

## Popups and charts

- Dropdowns and calendars open at `--z-popup`, above dialogs. Escape closes the popup first: the dialog
  looks for `.ui-popup[data-open]` or `[data-popup-layer][data-open]`. A closed dropdown stays in the
  page, so the `data-open` part matters.
- Charts are built from `components/charts` and wrapped in `components/reports`. Report charts keep
  their "Werte als Tabelle" table. Green means money in; everything else is ink.
- A full-page screenshot resizes the window and restarts the chart animation, so it can show empty
  charts. Check charts with a normal viewport screenshot.

## Shell

No topbar. `components/presentation/navigation.ts` is the only navigation config: a workspace has a
few sections (Finanzen nine, Sponsoring five), and a section with several routes shows them as section
tabs. A new route is a tab of an existing section, not a new sidebar entry.

- **Desktop and iPad:** a sidebar with two widths, expanded (240px, icon and label) and a slim rail
  (84px, icon over the full word; search, hidden amounts and account as named icons). Landscape iPad and
  desktop start expanded, portrait iPad starts slim. The button beside the name or Cmd/Ctrl+B switches,
  and the choice is kept per device (`<html data-sidebar>`, set before first paint). Never abbreviate a
  label to make it fit.
- **Section tabs:** underlined text links under the page title, rendered by the kit `Page`; screens do
  not add them or repeat them as buttons. Only permitted tabs show, one tab shows no bar, the bar
  scrolls sideways on narrow screens and is not printed. Filled `Tabs` are for filtering or for a level
  below, such as the audit area.
- **Phone:** a floating dock with the first four sections and "Mehr". The sheet holds search, the other
  sections with their tabs, the workspace switch and the account disclosure.
- **Quick search:** Cmd/Ctrl+K, or "Suchen" in the sidebar or the sheet, jumps to any permitted page
  and runs actions such as "Transaktion erfassen". An action is listed only if the viewer may do it.
- **Account:** the footer shows an avatar, name, class role and workspace. The rail shows the avatar
  with the full name and role in the tooltip. The account menu and the phone disclosure hold display
  choices, hidden amounts, the tour, Hilfe and the signed-in account actions.
- **Beträge verbergen:** the sidebar footer also has a shortcut for hiding amounts. The preference
  blurs every amount, amount field and receipt preview on this device, for
  showing the screen around. It works on the rendered text (`components/shell/money-mask.ts`), so
  screens need nothing. Chart bars and lines stay visible, and printing and exports keep real figures.

## Onboarding and Hilfe

- **Welcome tour:** one kit `Dialog` (`components/onboarding/OnboardingTour.tsx`), a bottom sheet on the
  phone and a 32rem panel on iPad and desktop. Four to six steps, each with one quiet black-and-white
  picture (`TourPicture`, inline SVG and kit shapes, never a screenshot), a headline and two short
  sentences. "Überspringen" is always on top, "Später", progress dots, "Zurück" and "Weiter" below; every
  target is 44px under coarse pointers. Focus rests on the main button, Tab stays inside, Escape closes,
  arrow keys change step, focus returns to what opened it. Motion is the dialog's own and collapses under
  `prefers-reduced-motion`.
- **First render:** the tour renders nothing on the server and on the first client render; an effect after
  mount reads `localStorage` and decides. It never opens in print, over another dialog or on sign-in pages.
- **Wording:** "du" for the reader, "ihr" for the class, short sentences, example text clearly marked as an
  example. The steps come from permissions, so nobody is shown a page they cannot open.
- **Hilfe:** `/dashboard/help` is not a section or a tab. Its entry, "Hilfe und Rundgang", lives in the sidebar
  foot, the "Mehr" sheet and quick search; the tour can be restarted from all three.

## Motion

Named curves in `tokens.css`. Press scales controls, dialogs pop or slide, menus drop in.
Everything collapses under `prefers-reduced-motion`.

## Sources

Product truth: `PRODUCT.md`. Orchard reference: `apps/frontend/DESIGN.md` in hackclub/orchard at commit `d703343`.

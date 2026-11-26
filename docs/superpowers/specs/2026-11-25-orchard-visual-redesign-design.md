> Superseded on 2026-11-26. The current design is described in `DESIGN.md`.

# Abi Vault Orchard Visual Redesign

**Status:** Proposed design for approval  
**Date:** 2026-11-25  
**Target branch:** `redesign/main`

## Intent

Replace the recently committed Egg-inspired interface with a complete adaptation of Hack Club Orchard's dashboard visual language and page composition. The finance committee should recognize the warmth, rounded workspace shell, strong page banner, segmented navigation, and panel rhythm of Orchard while still completing Abi Vault's bookkeeping tasks without ambiguity.

The user selected Orchard page layouts as well as Orchard styling. Orchard's current source and its light/dark project screenshots at commit `cf422b3c4790a85bc3cd4b449ecfb60d44b45ef4` are the reference. Abi Vault keeps its own name, mark, German content, finance facts, routes, permissions, and actions; Orchard logos, product copy, project data, and implementation code are not copied.

## Audience and operating scene

Finance committee members use Abi Vault mostly on iPhone and iPad to record income and expenses, attach and review receipts, count cash registers, track goals, and close accounting periods. Students have a read-only transparency view. The interface remains German and must make exact amounts, ownership, and review state easy to scan.

## Goals

- Replace the Egg monochrome palette, tight geometry, border-shadow treatment, and current page compositions with Orchard's warm, rounded, layered visual system.
- Carry Orchard's workspace shell and page hierarchy across the welcome/auth surfaces and every finance route: workspace selector, search, grouped sidebar, active navigation pill, page banner, contextual view tabs, toolbar, primary content panel, and supporting side panel where the screen has room.
- Apply the same visual rules in light and dark themes and across desktop, tablet, and phone layouts.
- Preserve Abi Vault's existing `--ui-*` variable names and global selector names as styling APIs. Change their mappings and their consumers without renaming or removing hooks.
- Keep current product behavior and use only values returned by existing data sources. Do not invent balances, member counts, activity, claims, or testimonials.

## Non-goals

- No changes to finance calculations, database schema, server actions, authentication, authorization, RLS, APIs, or bookkeeping workflows.
- No new payment/card feature and no changes to the optional bank integration. The existing connections screen may receive the same visual redesign; its gate and data access stay as they are.
- No Orchard logo, wordmark, project artwork, deployment terminology, or copied application code.
- No rewriting factual German product copy as part of the visual pass.

## Anti-goals

- Do not leave the old Egg look visible as a second design system.
- Do not put a large gradient or saturated accent behind dense transaction data. Use Orchard's color and banner treatment to establish the page and its real primary subject; keep ledger rows calm and readable.
- Do not create duplicate navigation, extra workflow steps, or decorative dashboard cards that repeat the same amount.
- Do not use color alone for income/expense, review state, or account status.
- Do not make the desktop layout a shrunken mobile layout, hide important information on phone, or allow document-level horizontal overflow.

## Orchard direction contract

### Visual language

- **Palette:** use Orchard's warm blush app ground (`#f7eeee`), near-white card surfaces (`#fffafa`), warm dark text (`#302627`), rose-tinted rules (`#eddedd`), and saturated rose/red action scale (`#df3047`, with darker text/action tones). Preserve green success and amber warning as semantic states. Dark mode uses the Orchard brown-black ground (`#180c0d`), raised surfaces (`#1c1111` / `#241919`), warm borders (`#2f2222`), and the dark rose scale.
- **Type:** Plus Jakarta Sans for interface text and JetBrains Mono for IDs and financial values that benefit from stable digit widths. Keep numerals tabular and retain readable German labels.
- **Shape and material:** use Orchard's larger rounded scale (approximately 10, 14, 18, 22, and 28px), softly outlined surfaces, restrained layered shadows, and rounded selected states. Use translucent/glass material only for menus and overlays where it does not reduce legibility. If the rounded-corner shape feature is unsupported, retain a smooth rounded fallback.
- **Texture and motion:** any background grain stays subtle and behind content. Use brief Orchard-like spring feedback for discrete navigation or press states; avoid ambient loops and preserve the existing reduced-motion behavior.
- **Brand:** keep Abi Vault name and assets. Use the Orchard visual grammar, not Hack Club's brand identity.

### Page composition

1. **Workspace shell:** on desktop, use an inset, rounded left rail with a workspace selector at the top, search below it, grouped finance navigation, a clear active pill, and the current account/profile area at the bottom. The main canvas begins beside it with a generous page gutter. On phone, use the existing thumb-first navigation pattern with a reachable menu for secondary routes.
2. **Page header:** place each route's title, existing description, current context, and one primary action in an Orchard-style page banner. Use the strongest warm/rose banner treatment on the overview and quieter variants for dense ledger/settings screens.
3. **View navigation and toolbar:** put only route-local views or filters in the segmented tab strip; the sidebar remains the sole top-level route navigation. Align search, period selection, filters, and secondary actions in the toolbar below the page header.
4. **Content:** use a wide main list/table/detail surface and a supporting side panel for a distinct summary or next action on roomy screens. Keep separate content groups only when they answer different finance questions. Stack them in task order on narrow screens.
5. **Phone and tablet:** reduce the sidebar to thumb-reachable navigation, stack the header content and actions, wrap or stack toolbars, and show dense tables as labeled rows when that preserves the same information more clearly. Dialogs and sheets keep all actions reachable above safe areas.

### Route map

| Surface | Orchard composition adapted to Abi Vault |
| --- | --- |
| Welcome and sign-in/sign-up | Warm branded entry panel, clear Abi Vault identity, one primary next step, and the existing Clerk flow. |
| Übersicht | Page banner leads with the real available class funds and active period; quick actions sit with the banner. Recent transactions form the main list, with goals and review work in a distinct side rail. |
| Transaktionen | Title/action banner, existing search and filters in an Orchard toolbar, a legible transaction list/table, and concise period or totals context in the side rail. |
| Belege | Upload action in the banner; existing review states become the segmented view control; review list and receipt/transaction context share the main/side-panel hierarchy. |
| Kassen | Register selector and add action in the header area; a register list or selected-register summary leads into its existing activity and count actions. |
| Ziele | Goal creation action and relevant period context in the banner; active/archived or existing goal filters in tabs; progress list with contributions/remaining amount easy to compare. |
| Berichte | Period selection in the header toolbar; existing report sections use the main panel and an aligned summary rail; charts retain readable labels and a text/table equivalent. |
| Personen | Invite action in the banner; member roster as the primary list; role and accountability details in the side panel without exposing private receipts to students. |
| Einstellungen | Orchard-style settings navigation beside a focused settings panel; retain existing fields and confirmation steps. |
| Zeiträume | Active period is prominent in the header; the existing chronological period list pairs with status and date context. |
| Bankverbindungen | If the current feature flag exposes the route, use the same header/panel composition for connection, consent, sync, and review state; keep visibility, masking, and consent behavior unchanged. |

## Approaches considered

1. **Full Orchard adaptation — selected by the user.** Carry Orchard's workspace shell, page hierarchy, warm palette, typography, surface shapes, shadows, states, and responsive composition through Abi Vault. Map all content to existing finance routes and actions. This matches the user's request to copy Orchard page layouts as well as styles.
2. **Orchard styling on current Egg layouts.** Lower structural risk, but would preserve the page composition the user asked to replace.
3. **Egg/Orchard hybrid.** Borrow Orchard's warm palette and fonts while retaining Egg's monochrome surfaces and tight geometry. Fastest, but least faithful to the requested reference and leaves two competing visual systems.

## Grounded visual exploration

The seven candidate systems considered for this audience were: Orchard's workspace dashboard (the user's pinned choice), a classroom cash ledger, a receipt book, an event cash-desk, a committee noticeboard, a school yearbook index, and a term-close account statement. Orchard is the selected visual world; the other systems do not replace it.

The concept seed's useful counterweights are retained as discipline only: warm consumer-app patterns reinforce a thumb-reachable mobile navigation; ticket/receipt patterns reinforce visible review and audit states; a visible grid is declined in favor of consistent column and numeric alignment; botanical sequence patterns reinforce comparable scales in reports; and the type-specimen pattern reinforces scale contrast between page titles and financial details. No second visual world is mixed into the UI.

## Constraints and acceptance

- Keep all current routes, labels, workflows, data meaning, and role restrictions. Admin/supervisor/student access remains unchanged.
- Preserve semantic HTML, keyboard access, visible focus, reduced-motion support, 44×44px touch targets, and WCAG AA text contrast in light and dark themes.
- At 375px, all important fields and actions remain readable and reachable with no document-level horizontal scrolling. Check representative tablet and desktop widths too.
- Verify loading, empty, error, disabled, and dialog/sheet states for changed screens; do not treat CSS inspection alone as visual acceptance.
- Capture and inspect every finance route at desktop and phone sizes in light and dark mode after implementation. Record observed evidence in the existing UI audit docs; leave unverified checks open.
- Run the Impeccable detector once on the changed UI paths after the build. Keep any non-mechanical review gaps explicit.

## Direction contract

THESIS: A school committee's shared money ledger, built with Orchard's warm workspace grammar rather than a cold banking dashboard or a spreadsheet.
OWN-WORLD: Revised by the user to black, white and grey. Light ground `#fafafa`, white surfaces, ink `#111111`; dark uses the Orchard docs scale verbatim (`#0a0a0a` ground, `#1a1a1a` surface, `#222222` raised, `#242424` border, `#ededed` ink). Rounded 10/14/18/22/28px geometry, soft layered shadows, Plus Jakarta Sans with JetBrains Mono figures.
STORY: A member opens the workspace, sees the real class balance in a banner, and completes a bookkeeping task through one clear list and one supporting rail.
FIRST VIEWPORT: Inset rounded rail with workspace selector/search/grouped nav and active pill; beside it a page banner with title, context and one action; below, a wide ledger panel with a distinct summary rail.
FORM: Full Orchard adaptation, the user-pinned direction. Seed key: orchard-workspace.
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance.

## Implementation left to the builder

- Inventory and replace Egg values in the stable token contract with Orchard mappings, then update the shell and route layouts without moving business state or action ownership.
- Reuse existing finance components and adapt their markup/CSS where Orchard's page hierarchy requires it; avoid duplicate sources of truth.
- Bundle or load the specified fonts using the project's existing Next.js conventions and confirm that production builds do not depend on a runtime network font fetch.
- Use the Orchard source reference and this document as the visual contract. Do not copy Orchard code or assets.

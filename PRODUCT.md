# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

The people who book the money are committee members with the `admin` and `supervisor` roles: the Abi finance lead, the treasurer and the finance and receipt team. They work mostly on iPhone and iPad, entering income and expenses, uploading receipts, counting cash boxes and closing accounting periods.

Students (`student` role) get a read-only transparency view of goals, totals and approved spending. The role names are used as written, not as the generic word "user".

Other committees work in their own workspace, for example Sponsoring. A person's role there (`lead`, `member` or `viewer`) is separate from the class role that governs Finanzen. See `docs/workspaces.md`.

## Product Purpose

Abi Vault is a shared workspace for a school graduation committee, with Finanzen as its core. It replaces scattered spreadsheets, chat messages and physical cash-box records with one reliable record of income and expenses, receipts, cash registers, goals, reports and accounting periods, and it makes members accountable for what they book. Success is a committee that can show, at any time, where the money came from and where it went.

It is a committee-finance tool. It is not a bank, a payment processor or a replacement for professional accounting software.

## Positioning

A finance workspace built around a class cash box and its receipts, with roles, audit history and locked accounting periods, so that students can see the numbers without seeing private receipts.

## Operating Context

- Official deployment uses Clerk for identity and organizations and Supabase (PostgreSQL, Row Level Security, private receipt storage). A separate public demo runs in local mode with sample data.
- Layouts adapt to desktop, tablet and phone. Touch is the main input for the people who book money.
- All UI text is German.

## Capabilities and Constraints

- Manual income and expense transactions (Einnahmen and Ausgaben). The class uses these two words.
- Receipt uploads, previews and review states.
- Cash registers and cash counts.
- Fundraising and savings goals.
- Reports and CSV exports.
- Member roles and invitation links.
- Admin-only accounting periods (Monatsabschluss).
- Plain-German help: a first-run welcome tour, the Hilfe page and short "?" hints. Everything is written for 15 to 19 year olds, in "du" and "ihr".
- Quick search over pages, actions and the data a person may see. A switch hides amounts on this device. Nothing here changes what a role may see.
- Presentation mode and a class letter built from real figures. Nothing is sent automatically.
- Bankverbindungen: optional, read-only import of bank transactions for the class account. Strict rules apply, see the section below.
- Product name in the UI, page titles and metadata: Abi Vault.
- Open: which words the class uses for cash counting, receipts and bookings (Kassensturz, Beleg, Buchung) has not been confirmed.

## Bankverbindungen

Bankverbindungen lets an admin or supervisor connect the class bank account so that its transactions can be read and reviewed in Abi Vault. It is an assistant for bookkeeping, not an automatic ledger. These rules are binding for every screen, API and job:

- **Visibility.** Students never see connected balances, bank transactions, account identifiers or connection status. Only admin and supervisor roles see the Bankverbindungen area at all.
- **Consent.** A connection starts only after an explicit consent step in German. The step states which bank account is linked, what is read (balances and transactions), for which purpose, and that consent can be revoked at any time. Consent is recorded with who gave it and when.
- **Revocation.** Revoking consent (Widerruf) ends further imports immediately and removes the stored connection. Already imported entries stay in the ledger only as normal bookings that a person accepted; they are not refreshed from the bank afterwards.
- **Review only.** Imported transactions are suggestions (Vorschläge zur Prüfung). They never enter the ledger automatically. A person with the right role accepts, edits or rejects each suggestion, and the accepted booking records that person as its author.
- **No card data.** Card numbers (PAN) are never stored or displayed. Account identifiers are shown masked, with only the last characters visible.
- **Scope.** Bankverbindungen does not move money, initiate payments or change balances on its own.

## Brand Commitments

- The name is Abi Vault.
- The look stays black and white, with rounded corners that are not square or fully boxed.
- Pages scroll and give content room. The layout follows `DESIGN.md`; the earlier "keep the current page grids" rule was lifted on 2026-11-26.

## Evidence on Hand

- Real product facts in `README.md` and `tech.md`.
- Seeded sample data in the isolated local database (not confirmed to look realistic).
- No testimonials, customer logos, benchmarks or screenshots of real usage. Future work must not invent them.

## Product Principles

1. Money figures are exact, readable and consistent everywhere.
2. Every booking can be traced to who made it and to its receipt.
3. Students see enough to trust the numbers and nothing private.
4. The interface is plain and quiet. It should not decorate the numbers.
5. Phone and iPad are first-class, not shrunken desktop layouts.

## Accessibility & Inclusion

Touch targets of at least 44px on iPhone and iPad. Text must remain readable at normal viewing distance without zooming. Light and dark themes must both keep body text at or above WCAG AA contrast.

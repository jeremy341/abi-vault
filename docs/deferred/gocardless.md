# GoCardless / Open Banking: dormant

GoCardless and direct bank-account synchronization are retained as dormant
integration code. They are not part of the current Abi Vault product and are not
wired into the new Bankverbindungen feature.

## The boundary

- **Bankverbindungen** is the product's bank-connection feature. It is an
  optional, read-only import for admins and supervisors, governed by the rules
  in `PRODUCT.md` (explicit and revocable German consent, imported transactions
  as review suggestions only, no student visibility of balances or transactions,
  no card numbers stored).
- **GoCardless / Open Banking** is the earlier integration. Its code stays
  dormant and untouched. Bankverbindungen must not import from, enable, or
  extend it, and the dormant code must not be reused as a shortcut.

The dormant GoCardless code stays untouched. Do not edit, delete, re-enable, or
refactor it as part of Bankverbindungen work.

Agents should not audit, extend, enable, or refactor the dormant area unless the
user explicitly reopens the GoCardless/Open Banking project:

- `features/banking/`
- `lib/banking/`
- `app/api/banking/`
- `app/api/cron/bank-sync/`
- provider-import migrations and bank connection schema (pre-existing
  `supabase/migrations`)

## Why it is kept

The current product is manual class finance plus receipts. The dormant code is
kept so that a future GoCardless integration can be reopened deliberately without
reconstructing it. Keep it intact and out of the import graph of new code.

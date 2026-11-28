# Repository scope

The active product scope is manual class finance, cash registers, receipts,
goals, reports, member accountability, and Bankverbindungen, plus the
workspace layer that lets other committees work beside Finanzen. Sponsoring is
the first of them. See `docs/workspaces.md` for roles and permissions.

Bankverbindungen is the read-only bank import through Enable Banking
(`lib/open-banking/`, `features/accounts/`, `app/api/accounts/`,
`components/accounts/`). The rules in `PRODUCT.md` are binding for it.

The GoCardless integration is deferred. Do not inspect, modify, enable, or
extend it unless the user explicitly requests that project. See
`docs/deferred/gocardless.md`.

# Abi Vault

Abi Vault gives a school graduation committee one place to track where its money came from and where it went. **Finanzen** covers bookkeeping and review. **Sponsoring** has its own workspace, team permissions, and pipeline.

[Open the public demo](https://abi-vault-demo.vercel.app/) · [How workspaces and roles work](docs/workspaces.md)

## What you can do

- Book income and expenses, attach and review receipts, and reconcile cash registers with confirmed cash counts.
- Track savings goals and member contributions, close accounting periods, and export reports as CSV.
- Invite members with role-based access. Auditors can review records; access to Sponsoring is separate from bookkeeping permission. Admins can restrict members and inspect changes.
- Track sponsor companies, contacts, pledges, packages, and templates. A pledge can link to a finance entry, but it doesn't book income on its own.
- Find your way: a short welcome tour and a Hilfe page in plain German, a quick search (Cmd/Ctrl+K) for pages, actions and bookings, a switch that hides amounts while you show the screen, and an install hint for the iPad or iPhone home screen.
- Show the class where the money went: a presentation mode and a ready-written letter built from the real figures, and plain checklists for the monthly close and the cash check.
- Optionally import read-only bank transactions for admin and supervisor review in the official app. Students don't see connected balances or transactions. The import never moves money, and suggestions aren't booked automatically.

## Pick the right environment

| | Official app | Public demo |
| --- | --- | --- |
| Branch | `main` | `open-source-demo` |
| Access | Clerk accounts, organizations, and invitations | Local mode with a fixed demo administrator; no Clerk at runtime |
| Data | Official Supabase project and private receipt bucket | Separate project and bucket with seeded sample data only |
| Bank connections | Off by default; optional Enable Banking integration | Off; never supply bank provider credentials |

Don't share credentials, storage, or databases between environments. The demo is not safe for real financial records. See [backend architecture](docs/backend-architecture.md) for Next.js, Clerk, Supabase, and the database access rules.

## Run the demo locally

You need Node.js 22 or later, pnpm, Docker, and the Supabase CLI.

```sh
git clone https://github.com/jeremy341/abi-vault.git
cd abi-vault
git switch open-source-demo
pnpm install
supabase start
supabase db reset
cp .env.example .env.local
```

In `.env.local`, use the **local** URL and keys printed by `supabase status` and a local-only 32-byte hex encryption key. Set `ABI_VAULT_LOCAL_MODE` and `NEXT_PUBLIC_ABI_VAULT_LOCAL_MODE` to `true` and keep the banking flags off. Run `pnpm dev` and open <http://localhost:3000>. The reset is for this local database, never a hosted project.

## Configure the official app

1. Create a Supabase project and a Clerk application with organizations enabled. Configure Clerk as a third-party identity provider in Supabase, set up the Clerk webhook, and provision the private `receipts` bucket required by the migrations.
2. Copy [.env.example](.env.example) to `.env.local` for local development. Set both local-mode flags to `false`. Keep Clerk secrets, the Supabase service-role key, webhook secrets, and the encryption key server-side.
3. Apply [the migrations](supabase/migrations/) to the intended database. For a hosted Supabase project, check the project reference before `supabase link --project-ref <project-ref>` and `supabase db push`. Apply the finance, workspace, and member-restriction migrations before exercising those protections.
4. Run `pnpm dev` locally, or configure the official Vercel project's own environment variables and build with `pnpm build`. Verify sign-in, invitations, protected actions, and private receipt access before sharing the deployment.

**Bankverbindungen:** Follow the [Enable Banking setup](docs/accounts/open-banking.md) before enabling it. Verify the consent, revocation, and review flow, and check that student accounts can't read raw bank data. Keep the provider private key out of the client. The older [GoCardless work](docs/deferred/gocardless.md) is deferred.

### Run the application with Docker

After configuring the chosen environment and its separate Supabase instance:

```sh
docker compose -f docker-compose.yaml up --build -d
```

Open <http://localhost:3000>. Stop the app with `docker compose -f docker-compose.yaml down`. Compose runs the Next.js app, not Supabase. If you host the demo, use a separate Vercel or Docker deployment tied to the demo branch and apply only the demo's migrations and seed. Check that sign-in, banking, and credentials stay isolated from the official app.

## Check a change

```sh
pnpm lint
pnpm test:unit
pnpm build
```

Before release, also check receipts, accounting periods, finance roles, a student view, the Sponsoring workspace, and the separate demo's English/USD copy. Check the Docker startup path if the change affects hosting. For a Stardance or Dockerize submission, check the current program rules separately. The existing Dockerize checklist covers a public repository, Hackatime tracking, a frontend, backend and storage, a Dockerfile and Compose file, and the run instructions above. Verify eligibility and authorship requirements before submitting.

[Contributing](CONTRIBUTING.md) · [Security reporting](SECURITY.md) · [MIT license](LICENSE)

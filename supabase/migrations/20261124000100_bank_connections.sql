begin;

alter table public.bank_connections
  add column if not exists session_id_encrypted text,
  add column if not exists pending_state_hash text,
  add column if not exists pending_nonce_hash text,
  add column if not exists pending_state_expires_at timestamptz;

create unique index if not exists bank_connections_organization_id_id_key
  on public.bank_connections (organization_id, id);

create table if not exists public.bank_accounts (
  id uuid primary key default gen_random_uuid(),
  organization_id text not null references public.committees(organization_id) on delete cascade,
  bank_connection_id uuid not null,
  provider_account_key text not null check (provider_account_key ~ '^[0-9a-f]{64}$'),
  institution_name text not null check (length(btrim(institution_name)) between 1 and 120),
  display_name text not null default 'Bankkonto' check (length(btrim(display_name)) between 1 and 80),
  iban_masked text check (iban_masked is null or iban_masked ~ '^•••• •••• •••• [A-Z0-9]{4}$'),
  currency char(3) not null default 'EUR' check (currency ~ '^[A-Z]{3}$'),
  balance_minor bigint,
  balance_type text,
  balance_updated_at timestamptz,
  last_synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (bank_connection_id, provider_account_key),
  unique (organization_id, id),
  foreign key (organization_id, bank_connection_id)
    references public.bank_connections(organization_id, id) on delete cascade
);

create table if not exists public.bank_transactions (
  id uuid primary key default gen_random_uuid(),
  organization_id text not null references public.committees(organization_id) on delete cascade,
  bank_account_id uuid not null,
  provider_transaction_key text not null check (provider_transaction_key ~ '^[0-9a-f]{64}$'),
  amount_minor bigint not null,
  currency char(3) not null default 'EUR' check (currency ~ '^[A-Z]{3}$'),
  counterparty text check (counterparty is null or length(counterparty) <= 120),
  description text not null default 'Bankumsatz' check (length(description) <= 500),
  booked_at date not null,
  review_status text not null default 'suggested'
    check (review_status in ('suggested', 'approved', 'dismissed')),
  reviewed_by text references public.profiles(clerk_user_id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (bank_account_id, provider_transaction_key),
  foreign key (organization_id, bank_account_id)
    references public.bank_accounts(organization_id, id) on delete cascade
);

create table if not exists public.bank_sync_runs (
  id uuid primary key default gen_random_uuid(),
  organization_id text not null references public.committees(organization_id) on delete cascade,
  bank_connection_id uuid not null,
  initiated_by text references public.profiles(clerk_user_id) on delete set null,
  trigger text not null check (trigger in ('manual', 'cron', 'consent')),
  status text not null default 'running' check (status in ('running', 'succeeded', 'failed')),
  accounts_synced integer not null default 0 check (accounts_synced >= 0),
  transactions_synced integer not null default 0 check (transactions_synced >= 0),
  error_code text,
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  foreign key (organization_id, bank_connection_id)
    references public.bank_connections(organization_id, id) on delete cascade
);

create index if not exists bank_accounts_organization_connection_idx
  on public.bank_accounts (organization_id, bank_connection_id);
create index if not exists bank_transactions_suggestions_idx
  on public.bank_transactions (organization_id, review_status, booked_at desc);
create index if not exists bank_sync_runs_connection_started_idx
  on public.bank_sync_runs (organization_id, bank_connection_id, started_at desc);
create unique index if not exists bank_sync_runs_one_running_per_connection
  on public.bank_sync_runs (bank_connection_id) where status = 'running';

alter table public.bank_connections enable row level security;
alter table public.bank_accounts enable row level security;
alter table public.bank_transactions enable row level security;
alter table public.bank_sync_runs enable row level security;

drop policy if exists bank_connections_member_select on public.bank_connections;
drop policy if exists bank_connections_admin_supervisor_insert on public.bank_connections;
drop policy if exists bank_connections_admin_supervisor_update on public.bank_connections;

drop policy if exists bank_connections_bank_data_select on public.bank_connections;
create policy bank_connections_bank_data_select on public.bank_connections
  for select to authenticated
  using (
    organization_id = app_private.current_organization_id()
    and app_private.has_role(organization_id, array['admin', 'supervisor']::public.app_role[])
  );

drop policy if exists bank_connections_bank_data_insert on public.bank_connections;
create policy bank_connections_bank_data_insert on public.bank_connections
  for insert to authenticated
  with check (
    organization_id = app_private.current_organization_id()
    and app_private.has_role(organization_id, array['admin', 'supervisor']::public.app_role[])
  );

drop policy if exists bank_connections_bank_data_update on public.bank_connections;
create policy bank_connections_bank_data_update on public.bank_connections
  for update to authenticated
  using (
    organization_id = app_private.current_organization_id()
    and app_private.has_role(organization_id, array['admin', 'supervisor']::public.app_role[])
  )
  with check (
    organization_id = app_private.current_organization_id()
    and app_private.has_role(organization_id, array['admin', 'supervisor']::public.app_role[])
  );

create policy bank_accounts_bank_data_select on public.bank_accounts
  for select to authenticated
  using (
    organization_id = app_private.current_organization_id()
    and app_private.has_role(organization_id, array['admin', 'supervisor']::public.app_role[])
  );
create policy bank_accounts_bank_data_insert on public.bank_accounts
  for insert to authenticated
  with check (
    organization_id = app_private.current_organization_id()
    and app_private.has_role(organization_id, array['admin', 'supervisor']::public.app_role[])
  );
create policy bank_accounts_bank_data_update on public.bank_accounts
  for update to authenticated
  using (
    organization_id = app_private.current_organization_id()
    and app_private.has_role(organization_id, array['admin', 'supervisor']::public.app_role[])
  )
  with check (
    organization_id = app_private.current_organization_id()
    and app_private.has_role(organization_id, array['admin', 'supervisor']::public.app_role[])
  );

create policy bank_transactions_bank_data_select on public.bank_transactions
  for select to authenticated
  using (
    organization_id = app_private.current_organization_id()
    and app_private.has_role(organization_id, array['admin', 'supervisor']::public.app_role[])
  );
create policy bank_transactions_bank_data_insert on public.bank_transactions
  for insert to authenticated
  with check (
    organization_id = app_private.current_organization_id()
    and app_private.has_role(organization_id, array['admin', 'supervisor']::public.app_role[])
  );
create policy bank_transactions_bank_data_update on public.bank_transactions
  for update to authenticated
  using (
    organization_id = app_private.current_organization_id()
    and app_private.has_role(organization_id, array['admin', 'supervisor']::public.app_role[])
  )
  with check (
    organization_id = app_private.current_organization_id()
    and app_private.has_role(organization_id, array['admin', 'supervisor']::public.app_role[])
  );

create policy bank_sync_runs_bank_data_select on public.bank_sync_runs
  for select to authenticated
  using (
    organization_id = app_private.current_organization_id()
    and app_private.has_role(organization_id, array['admin', 'supervisor']::public.app_role[])
  );
create policy bank_sync_runs_bank_data_insert on public.bank_sync_runs
  for insert to authenticated
  with check (
    organization_id = app_private.current_organization_id()
    and app_private.has_role(organization_id, array['admin', 'supervisor']::public.app_role[])
  );
create policy bank_sync_runs_bank_data_update on public.bank_sync_runs
  for update to authenticated
  using (
    organization_id = app_private.current_organization_id()
    and app_private.has_role(organization_id, array['admin', 'supervisor']::public.app_role[])
  )
  with check (
    organization_id = app_private.current_organization_id()
    and app_private.has_role(organization_id, array['admin', 'supervisor']::public.app_role[])
  );

grant select, insert, update on public.bank_connections to authenticated;
grant select, insert, update on public.bank_accounts to authenticated;
grant select, insert, update on public.bank_transactions to authenticated;
grant select, insert, update on public.bank_sync_runs to authenticated;
grant all on public.bank_connections, public.bank_accounts, public.bank_transactions, public.bank_sync_runs to service_role;

commit;

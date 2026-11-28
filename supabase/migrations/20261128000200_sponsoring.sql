-- Sponsoring workspace: companies the committee approaches, and every contact with them.
--
-- Read: lead, member, viewer. Write: lead, member. Archive and delete: lead.
-- An admin of the class counts as lead. Money pledged here is a promise, not a booking:
-- it never touches the ledger.

begin;

create type public.sponsor_status as enum (
  'idea', 'contacted', 'replied', 'negotiating', 'pledged', 'paid', 'declined'
);

create table public.sponsor_companies (
  id uuid primary key default gen_random_uuid(),
  organization_id text not null references public.committees(organization_id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 160),
  branch text check (length(branch) <= 80),
  contact_name text check (length(contact_name) <= 120),
  contact_email text check (length(contact_email) <= 200),
  contact_phone text check (length(contact_phone) <= 60),
  website text check (length(website) <= 300),
  status public.sponsor_status not null default 'idea',
  owner_clerk_user_id text references public.profiles(clerk_user_id) on delete set null,
  asked_amount_minor bigint check (asked_amount_minor is null or asked_amount_minor >= 0),
  pledged_amount_minor bigint check (pledged_amount_minor is null or pledged_amount_minor >= 0),
  next_step text check (length(next_step) <= 300),
  next_step_on date,
  notes text check (length(notes) <= 4000),
  created_by text not null references public.profiles(clerk_user_id) on delete restrict,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index sponsor_companies_org_idx on public.sponsor_companies (organization_id, status) where archived_at is null;
create index sponsor_companies_due_idx on public.sponsor_companies (organization_id, next_step_on) where archived_at is null and next_step_on is not null;

create table public.sponsor_activities (
  id uuid primary key default gen_random_uuid(),
  organization_id text not null references public.committees(organization_id) on delete cascade,
  company_id uuid not null references public.sponsor_companies(id) on delete cascade,
  kind text not null check (kind in ('email', 'call', 'meeting', 'letter', 'note')),
  occurred_on date not null default current_date,
  summary text not null check (length(btrim(summary)) between 1 and 2000),
  created_by text not null references public.profiles(clerk_user_id) on delete restrict,
  created_at timestamptz not null default now()
);
create index sponsor_activities_company_idx on public.sponsor_activities (company_id, occurred_on desc);

create trigger sponsor_companies_touch_updated_at
before update on public.sponsor_companies
for each row execute function app_private.touch_updated_at();

create trigger sponsor_companies_audit
after insert or update or delete on public.sponsor_companies
for each row execute function app_private.write_audit_log();

create trigger sponsor_activities_audit
after insert or update or delete on public.sponsor_activities
for each row execute function app_private.write_audit_log();

-- A pledge or payment needs an amount; "paid" never reaches the ledger from here.
alter table public.sponsor_companies add constraint sponsor_pledge_has_amount
  check (status not in ('pledged', 'paid') or pledged_amount_minor is not null);

-- ---------------------------------------------------------------- policies
alter table public.sponsor_companies enable row level security;
alter table public.sponsor_activities enable row level security;

create policy sponsor_companies_select on public.sponsor_companies
  for select to authenticated
  using (
    organization_id = app_private.current_organization_id()
    and app_private.can_workspace(organization_id, 'sponsoring', array['lead', 'member', 'viewer'])
  );

create policy sponsor_companies_insert on public.sponsor_companies
  for insert to authenticated
  with check (
    organization_id = app_private.current_organization_id()
    and created_by = app_private.current_clerk_user_id()
    and app_private.can_workspace(organization_id, 'sponsoring', array['lead', 'member'])
  );

create policy sponsor_companies_update on public.sponsor_companies
  for update to authenticated
  using (
    organization_id = app_private.current_organization_id()
    and app_private.can_workspace(organization_id, 'sponsoring', array['lead', 'member'])
  )
  with check (
    organization_id = app_private.current_organization_id()
    and app_private.can_workspace(organization_id, 'sponsoring', array['lead', 'member'])
  );

-- Only a lead may archive: an archived row is hidden, so the check is on the change itself.
create or replace function app_private.guard_sponsor_archive()
returns trigger
language plpgsql
security definer
set search_path = public, app_private, pg_catalog
as $$
begin
  if (new.archived_at is distinct from old.archived_at)
    and not app_private.can_workspace(new.organization_id, 'sponsoring', array['lead']) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if new.organization_id is distinct from old.organization_id or new.created_by is distinct from old.created_by then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger sponsor_companies_guard_archive
before update on public.sponsor_companies
for each row execute function app_private.guard_sponsor_archive();

create policy sponsor_activities_select on public.sponsor_activities
  for select to authenticated
  using (
    organization_id = app_private.current_organization_id()
    and app_private.can_workspace(organization_id, 'sponsoring', array['lead', 'member', 'viewer'])
  );

create policy sponsor_activities_insert on public.sponsor_activities
  for insert to authenticated
  with check (
    organization_id = app_private.current_organization_id()
    and created_by = app_private.current_clerk_user_id()
    and app_private.can_workspace(organization_id, 'sponsoring', array['lead', 'member'])
    and exists (
      select 1 from public.sponsor_companies company
      where company.id = company_id and company.organization_id = sponsor_activities.organization_id
    )
  );

-- An entry stays as written; only its author or a lead may remove it.
create policy sponsor_activities_delete on public.sponsor_activities
  for delete to authenticated
  using (
    organization_id = app_private.current_organization_id()
    and (
      app_private.can_workspace(organization_id, 'sponsoring', array['lead'])
      or (created_by = app_private.current_clerk_user_id() and app_private.can_workspace(organization_id, 'sponsoring', array['member']))
    )
  );

-- ---------------------------------------------------------------- grants
revoke all on public.sponsor_companies, public.sponsor_activities from anon, authenticated;
grant select, insert, update on public.sponsor_companies to authenticated;
grant select, insert, delete on public.sponsor_activities to authenticated;
grant all on public.sponsor_companies, public.sponsor_activities to service_role;

commit;

-- Finance controls, round 1: the shared foundation the control features build on.
--
-- finance_controls: one row per class with the rules the committee chose. A class without a
-- row gets the defaults through app_private.finance_control(): the rules are on by default.
-- finance_auditors: people who may inspect Finanzen read-only (Kassenpruefer). They keep their
-- class role (usually student) and gain an audit area; no existing policy is changed.

begin;

create table public.finance_controls (
  organization_id text primary key references public.committees(organization_id) on delete cascade,
  -- A receipt cannot be approved by the person who uploaded it, while another eligible reviewer exists.
  four_eyes boolean not null default true,
  -- Expenses above this amount stay "Zu pruefen" until a receipt is approved. null = off.
  receipt_required_above_minor bigint check (receipt_required_above_minor is null or receipt_required_above_minor >= 0),
  -- Cash counts with a difference or a balance above this need a second person. null = off.
  cash_count_confirm_above_minor bigint check (cash_count_confirm_above_minor is null or cash_count_confirm_above_minor >= 0),
  -- A missing receipt is reminded after this many days.
  receipt_reminder_days integer not null default 7 check (receipt_reminder_days between 1 and 90),
  updated_by text references public.profiles(clerk_user_id) on delete set null,
  updated_at timestamptz not null default now()
);

create trigger finance_controls_touch_updated_at before update on public.finance_controls
for each row execute function app_private.touch_updated_at();
create trigger finance_controls_audit after insert or update or delete on public.finance_controls
for each row execute function app_private.write_audit_log();

alter table public.finance_controls enable row level security;

create policy finance_controls_select on public.finance_controls for select to authenticated
  using (organization_id = app_private.current_organization_id()
    and app_private.has_role(organization_id, array['admin', 'supervisor']::public.app_role[]));
create policy finance_controls_insert on public.finance_controls for insert to authenticated
  with check (organization_id = app_private.current_organization_id()
    and app_private.has_role(organization_id, array['admin']::public.app_role[]));
create policy finance_controls_update on public.finance_controls for update to authenticated
  using (organization_id = app_private.current_organization_id()
    and app_private.has_role(organization_id, array['admin']::public.app_role[]))
  with check (organization_id = app_private.current_organization_id()
    and app_private.has_role(organization_id, array['admin']::public.app_role[]));

-- The rules of one class, with the defaults filled in for a class that never saved any.
create or replace function app_private.finance_control(target_organization_id text)
returns table (
  four_eyes boolean,
  receipt_required_above_minor bigint,
  cash_count_confirm_above_minor bigint,
  receipt_reminder_days integer
)
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select
    coalesce(control.four_eyes, true),
    case when control.organization_id is null then 2500::bigint else control.receipt_required_above_minor end,
    case when control.organization_id is null then 5000::bigint else control.cash_count_confirm_above_minor end,
    coalesce(control.receipt_reminder_days, 7)
  from (select 1) as one
  left join public.finance_controls control on control.organization_id = target_organization_id;
$$;

-- Another active, unrestricted admin or supervisor besides `excluded_user` who could do the second check.
create or replace function app_private.has_second_reviewer(target_organization_id text, excluded_user text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select exists (
    select 1
    from public.committee_memberships membership
    where membership.organization_id = target_organization_id
      and membership.status = 'active'
      and membership.role in ('admin', 'supervisor')
      and membership.clerk_user_id <> excluded_user
      and not exists (
        select 1 from public.member_restrictions restriction
        where restriction.organization_id = membership.organization_id
          and restriction.clerk_user_id = membership.clerk_user_id
          and restriction.lifted_at is null
          and (restriction.until_at is null or restriction.until_at > now())
      )
  );
$$;

-- ---------------------------------------------------------------- auditors
create table public.finance_auditors (
  organization_id text not null references public.committees(organization_id) on delete cascade,
  clerk_user_id text not null references public.profiles(clerk_user_id) on delete cascade,
  created_by text not null references public.profiles(clerk_user_id) on delete restrict,
  created_at timestamptz not null default now(),
  primary key (organization_id, clerk_user_id)
);

create trigger finance_auditors_audit after insert or update or delete on public.finance_auditors
for each row execute function app_private.write_audit_log();

alter table public.finance_auditors enable row level security;

-- An admin sees the list; a person sees only their own entry. Changes go through functions of the auditor feature.
create policy finance_auditors_select on public.finance_auditors for select to authenticated
  using (organization_id = app_private.current_organization_id()
    and (app_private.has_role(organization_id, array['admin']::public.app_role[])
      or clerk_user_id = app_private.current_clerk_user_id()));

create or replace function app_private.is_finance_auditor(target_organization_id text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select exists (
    select 1
    from public.finance_auditors auditor
    join public.committee_memberships membership
      on membership.organization_id = auditor.organization_id
     and membership.clerk_user_id = auditor.clerk_user_id
     and membership.status = 'active'
    where auditor.organization_id = target_organization_id
      and auditor.clerk_user_id = app_private.current_clerk_user_id()
  );
$$;

-- ---------------------------------------------------------------- grants
revoke all on public.finance_controls, public.finance_auditors from anon, authenticated;
grant select, insert, update on public.finance_controls to authenticated;
grant select on public.finance_auditors to authenticated;
grant all on public.finance_controls, public.finance_auditors to service_role;
grant execute on function app_private.finance_control(text) to authenticated, service_role;
grant execute on function app_private.has_second_reviewer(text, text) to authenticated, service_role;
grant execute on function app_private.is_finance_auditor(text) to authenticated, service_role;

commit;

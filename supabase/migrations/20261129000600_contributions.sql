-- Class contributions: an auditable record of what members owe and what they report paying.
-- Recording a contribution payment is separate from creating a Finanzen ledger booking.

begin;

create table if not exists public.contribution_plans (
  id uuid primary key default gen_random_uuid(),
  organization_id text not null references public.committees(organization_id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 120),
  description text check (description is null or length(description) <= 4000),
  amount_minor bigint not null check (amount_minor > 0),
  due_on date not null,
  created_by text not null references public.profiles(clerk_user_id) on delete restrict,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint contribution_plans_id_organization_key unique (id, organization_id)
);

create table if not exists public.contribution_dues (
  id uuid primary key default gen_random_uuid(),
  organization_id text not null references public.committees(organization_id) on delete cascade,
  plan_id uuid not null,
  clerk_user_id text not null references public.profiles(clerk_user_id) on delete restrict,
  amount_minor bigint not null default null check (amount_minor >= 0),
  waived_reason text check (waived_reason is null or length(btrim(waived_reason)) between 1 and 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint contribution_dues_plan_member_key unique (plan_id, clerk_user_id),
  constraint contribution_dues_id_organization_key unique (id, organization_id),
  constraint contribution_dues_plan_organization_fkey
    foreign key (plan_id, organization_id)
    references public.contribution_plans(id, organization_id) on delete cascade
);

create table if not exists public.contribution_payments (
  id uuid primary key default gen_random_uuid(),
  organization_id text not null references public.committees(organization_id) on delete cascade,
  due_id uuid not null,
  amount_minor bigint not null check (amount_minor > 0),
  paid_on date not null,
  method text not null check (method in ('cash', 'transfer', 'other')),
  note text check (note is null or length(note) <= 500),
  recorded_by text not null references public.profiles(clerk_user_id) on delete restrict,
  idempotency_key text not null check (length(btrim(idempotency_key)) between 8 and 160),
  voided_at timestamptz,
  voided_by text references public.profiles(clerk_user_id) on delete set null,
  void_reason text check (void_reason is null or length(btrim(void_reason)) between 1 and 500),
  created_at timestamptz not null default now(),
  constraint contribution_payments_idempotency_key unique (organization_id, idempotency_key),
  constraint contribution_payments_void_fields_check check (
    (voided_at is null and voided_by is null and void_reason is null)
    or (voided_at is not null and voided_by is not null and void_reason is not null)
  ),
  constraint contribution_payments_due_organization_fkey
    foreign key (due_id, organization_id)
    references public.contribution_dues(id, organization_id) on delete cascade
);

create index if not exists contribution_plans_org_active_idx
  on public.contribution_plans (organization_id, due_on, created_at desc)
  where archived_at is null;
create index if not exists contribution_dues_plan_idx
  on public.contribution_dues (organization_id, plan_id, clerk_user_id);
create index if not exists contribution_payments_due_date_idx
  on public.contribution_payments (organization_id, due_id, paid_on desc, created_at desc);

create or replace function app_private.guard_contribution_due()
returns trigger
language plpgsql
security definer
set search_path = public, app_private, pg_catalog
as $$
declare
  plan_amount bigint;
  active_payment_total bigint;
begin
  select plan.amount_minor into plan_amount
  from public.contribution_plans plan
  where plan.id = new.plan_id
    and plan.organization_id = new.organization_id
    and plan.archived_at is null;

  if not found then
    raise exception 'PLAN_NOT_FOUND' using errcode = 'P0001';
  end if;

  if new.amount_minor is null then
    new.amount_minor := plan_amount;
  end if;

  if new.amount_minor < 0 or new.amount_minor > plan_amount then
    raise exception 'INVALID_DUE_AMOUNT' using errcode = 'P0001';
  end if;

  if new.amount_minor < plan_amount and nullif(btrim(coalesce(new.waived_reason, '')), '') is null then
    raise exception 'DUE_REQUIRES_REASON' using errcode = 'P0001';
  end if;

  if not exists (
    select 1
    from public.committee_memberships membership
    where membership.organization_id = new.organization_id
      and membership.clerk_user_id = new.clerk_user_id
      and membership.status = 'active'
      and membership.role in ('student', 'supervisor', 'admin')
  ) then
    raise exception 'MEMBER_NOT_FOUND' using errcode = 'P0001';
  end if;

  if tg_op = 'UPDATE' and new.amount_minor is distinct from old.amount_minor then
    select coalesce(sum(payment.amount_minor), 0)::bigint into active_payment_total
    from public.contribution_payments payment
    where payment.organization_id = new.organization_id
      and payment.due_id = new.id
      and payment.voided_at is null;

    if new.amount_minor < active_payment_total then
      raise exception 'DUE_AMOUNT_BELOW_PAID' using errcode = 'P0001';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists contribution_plans_touch_updated_at on public.contribution_plans;
create trigger contribution_plans_touch_updated_at
before update on public.contribution_plans
for each row execute function app_private.touch_updated_at();

drop trigger if exists contribution_dues_guard on public.contribution_dues;
create trigger contribution_dues_guard
before insert or update on public.contribution_dues
for each row execute function app_private.guard_contribution_due();

drop trigger if exists contribution_dues_touch_updated_at on public.contribution_dues;
create trigger contribution_dues_touch_updated_at
before update on public.contribution_dues
for each row execute function app_private.touch_updated_at();

drop trigger if exists contribution_plans_audit on public.contribution_plans;
create trigger contribution_plans_audit
after insert or update or delete on public.contribution_plans
for each row execute function app_private.write_audit_log();

drop trigger if exists contribution_dues_audit on public.contribution_dues;
create trigger contribution_dues_audit
after insert or update or delete on public.contribution_dues
for each row execute function app_private.write_audit_log();

drop trigger if exists contribution_payments_audit on public.contribution_payments;
create trigger contribution_payments_audit
after insert or update or delete on public.contribution_payments
for each row execute function app_private.write_audit_log();

alter table public.contribution_plans enable row level security;
alter table public.contribution_dues enable row level security;
alter table public.contribution_payments enable row level security;

drop policy if exists contribution_plans_member_select on public.contribution_plans;
create policy contribution_plans_member_select on public.contribution_plans
for select to authenticated
using (
  organization_id = app_private.current_organization_id()
  and archived_at is null
  and app_private.is_member(organization_id)
);

drop policy if exists contribution_dues_member_select on public.contribution_dues;
create policy contribution_dues_member_select on public.contribution_dues
for select to authenticated
using (
  organization_id = app_private.current_organization_id()
  and exists (
    select 1
    from public.contribution_plans plan
    where plan.id = contribution_dues.plan_id
      and plan.organization_id = contribution_dues.organization_id
      and plan.archived_at is null
  )
  and (
    clerk_user_id = app_private.current_clerk_user_id()
    or app_private.has_role(organization_id, array['admin', 'supervisor']::public.app_role[])
  )
);

drop policy if exists contribution_payments_member_select on public.contribution_payments;
create policy contribution_payments_member_select on public.contribution_payments
for select to authenticated
using (
  organization_id = app_private.current_organization_id()
  and exists (
    select 1
    from public.contribution_dues due
    join public.contribution_plans plan
      on plan.id = due.plan_id
     and plan.organization_id = due.organization_id
    where due.id = contribution_payments.due_id
      and due.organization_id = contribution_payments.organization_id
      and plan.archived_at is null
      and (
        due.clerk_user_id = app_private.current_clerk_user_id()
        or app_private.has_role(due.organization_id, array['admin', 'supervisor']::public.app_role[])
      )
  )
);

revoke all on public.contribution_plans, public.contribution_dues, public.contribution_payments from anon, authenticated;
grant select on public.contribution_plans, public.contribution_dues, public.contribution_payments to authenticated;
grant all on public.contribution_plans, public.contribution_dues, public.contribution_payments to service_role;

create or replace function public.create_contribution_plan(
  p_organization_id text,
  p_title text,
  p_description text,
  p_amount_minor bigint,
  p_due_on date,
  p_include_all boolean
)
returns uuid
language plpgsql
security definer
set search_path = public, app_private, pg_catalog
as $$
declare
  new_plan_id uuid;
begin
  if p_organization_id is distinct from app_private.current_organization_id()
    or not app_private.has_role(p_organization_id, array['admin', 'supervisor']::public.app_role[]) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  if p_title is null or length(btrim(p_title)) not between 1 and 120
    or p_description is not null and length(p_description) > 4000
    or p_amount_minor is null or p_amount_minor <= 0
    or p_due_on is null or p_include_all is null then
    raise exception 'INVALID_PLAN' using errcode = 'P0001';
  end if;

  insert into public.contribution_plans (
    organization_id, title, description, amount_minor, due_on, created_by
  ) values (
    p_organization_id, btrim(p_title), nullif(btrim(coalesce(p_description, '')), ''),
    p_amount_minor, p_due_on, app_private.current_clerk_user_id()
  ) returning id into new_plan_id;

  if p_include_all then
    insert into public.contribution_dues (
      organization_id, plan_id, clerk_user_id, amount_minor
    )
    select p_organization_id, new_plan_id, membership.clerk_user_id, p_amount_minor
    from public.committee_memberships membership
    where membership.organization_id = p_organization_id
      and membership.status = 'active'
      and membership.role in ('student', 'supervisor', 'admin')
    on conflict (plan_id, clerk_user_id) do nothing;
  end if;

  return new_plan_id;
end;
$$;

create or replace function public.add_contribution_due(
  p_organization_id text,
  p_plan_id uuid,
  p_clerk_user_id text,
  p_amount_minor bigint default null,
  p_waived_reason text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, app_private, pg_catalog
as $$
declare
  plan_amount bigint;
  new_due_id uuid;
begin
  if p_organization_id is distinct from app_private.current_organization_id()
    or not app_private.has_role(p_organization_id, array['admin', 'supervisor']::public.app_role[]) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  select plan.amount_minor into plan_amount
  from public.contribution_plans plan
  where plan.id = p_plan_id
    and plan.organization_id = p_organization_id
    and plan.archived_at is null;
  if not found then
    raise exception 'PLAN_NOT_FOUND' using errcode = 'P0001';
  end if;

  if not exists (
    select 1 from public.committee_memberships membership
    where membership.organization_id = p_organization_id
      and membership.clerk_user_id = p_clerk_user_id
      and membership.status = 'active'
      and membership.role in ('student', 'supervisor', 'admin')
  ) then
    raise exception 'MEMBER_NOT_FOUND' using errcode = 'P0001';
  end if;

  if p_amount_minor is not null and (p_amount_minor < 0 or p_amount_minor > plan_amount) then
    raise exception 'INVALID_DUE_AMOUNT' using errcode = 'P0001';
  end if;
  if coalesce(p_amount_minor, plan_amount) < plan_amount
    and nullif(btrim(coalesce(p_waived_reason, '')), '') is null then
    raise exception 'DUE_REQUIRES_REASON' using errcode = 'P0001';
  end if;

  insert into public.contribution_dues (
    organization_id, plan_id, clerk_user_id, amount_minor, waived_reason
  ) values (
    p_organization_id, p_plan_id, p_clerk_user_id, p_amount_minor,
    nullif(btrim(coalesce(p_waived_reason, '')), '')
  ) returning id into new_due_id;

  return new_due_id;
exception
  when unique_violation then
    raise exception 'DUE_EXISTS' using errcode = 'P0001';
end;
$$;

create or replace function public.record_contribution_payment(
  p_organization_id text,
  p_due_id uuid,
  p_amount_minor bigint,
  p_paid_on date,
  p_method text,
  p_note text,
  p_idempotency_key text
)
returns uuid
language plpgsql
security definer
set search_path = public, app_private, pg_catalog
as $$
declare
  existing public.contribution_payments%rowtype;
  due_row public.contribution_dues%rowtype;
  active_paid bigint;
  new_payment_id uuid;
begin
  if p_organization_id is distinct from app_private.current_organization_id()
    or not app_private.has_role(p_organization_id, array['admin', 'supervisor']::public.app_role[]) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  if p_due_id is null or p_amount_minor is null or p_amount_minor <= 0
    or p_paid_on is null or p_method is null or p_method not in ('cash', 'transfer', 'other')
    or p_note is not null and length(p_note) > 500
    or p_idempotency_key is null or length(btrim(p_idempotency_key)) not between 8 and 160 then
    raise exception 'INVALID_PAYMENT' using errcode = 'P0001';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_organization_id || ':' || p_idempotency_key, 0));
  select payment.* into existing
  from public.contribution_payments payment
  where payment.organization_id = p_organization_id
    and payment.idempotency_key = p_idempotency_key;
  if found then
    if existing.due_id = p_due_id
      and existing.amount_minor = p_amount_minor
      and existing.paid_on = p_paid_on
      and existing.method = p_method
      and existing.note is not distinct from nullif(btrim(coalesce(p_note, '')), '') then
      return existing.id;
    end if;
    raise exception 'IDEMPOTENCY_CONFLICT' using errcode = 'P0001';
  end if;

  select due.* into due_row
  from public.contribution_dues due
  join public.contribution_plans plan
    on plan.id = due.plan_id
   and plan.organization_id = due.organization_id
  where due.id = p_due_id
    and due.organization_id = p_organization_id
    and plan.archived_at is null
  for update of due;
  if not found then
    raise exception 'DUE_NOT_FOUND' using errcode = 'P0001';
  end if;
  if due_row.amount_minor = 0 and due_row.waived_reason is not null then
    raise exception 'DUE_WAIVED' using errcode = 'P0001';
  end if;

  select coalesce(sum(payment.amount_minor), 0)::bigint into active_paid
  from public.contribution_payments payment
  where payment.organization_id = p_organization_id
    and payment.due_id = p_due_id
    and payment.voided_at is null;
  if p_amount_minor > due_row.amount_minor - active_paid then
    raise exception 'PAYMENT_EXCEEDS_OPEN' using errcode = 'P0001';
  end if;

  insert into public.contribution_payments (
    organization_id, due_id, amount_minor, paid_on, method, note, recorded_by, idempotency_key
  ) values (
    p_organization_id, p_due_id, p_amount_minor, p_paid_on, p_method,
    nullif(btrim(coalesce(p_note, '')), ''), app_private.current_clerk_user_id(), btrim(p_idempotency_key)
  ) returning id into new_payment_id;

  return new_payment_id;
end;
$$;

create or replace function public.void_contribution_payment(
  p_organization_id text,
  p_payment_id uuid,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = public, app_private, pg_catalog
as $$
declare
  payment_row public.contribution_payments%rowtype;
begin
  if p_organization_id is distinct from app_private.current_organization_id()
    or not app_private.has_role(p_organization_id, array['admin', 'supervisor']::public.app_role[]) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if p_payment_id is null or length(btrim(coalesce(p_reason, ''))) not between 1 and 500 then
    raise exception 'INVALID_REASON' using errcode = 'P0001';
  end if;

  select payment.* into payment_row
  from public.contribution_payments payment
  join public.contribution_dues due
    on due.id = payment.due_id
   and due.organization_id = payment.organization_id
  join public.contribution_plans plan
    on plan.id = due.plan_id
   and plan.organization_id = due.organization_id
  where payment.id = p_payment_id
    and payment.organization_id = p_organization_id
    and plan.archived_at is null
  for update of payment;
  if not found then
    raise exception 'PAYMENT_NOT_FOUND' using errcode = 'P0001';
  end if;
  if payment_row.voided_at is not null then
    raise exception 'PAYMENT_ALREADY_VOIDED' using errcode = 'P0001';
  end if;

  update public.contribution_payments
  set voided_at = now(),
      voided_by = app_private.current_clerk_user_id(),
      void_reason = btrim(p_reason)
  where id = p_payment_id and organization_id = p_organization_id;
end;
$$;

create or replace function public.waive_contribution_due(
  p_organization_id text,
  p_due_id uuid,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = public, app_private, pg_catalog
as $$
declare
  due_row public.contribution_dues%rowtype;
  active_paid bigint;
begin
  if p_organization_id is distinct from app_private.current_organization_id()
    or not app_private.has_role(p_organization_id, array['admin', 'supervisor']::public.app_role[]) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if p_due_id is null or length(btrim(coalesce(p_reason, ''))) not between 1 and 500 then
    raise exception 'INVALID_REASON' using errcode = 'P0001';
  end if;

  select due.* into due_row
  from public.contribution_dues due
  join public.contribution_plans plan
    on plan.id = due.plan_id
   and plan.organization_id = due.organization_id
  where due.id = p_due_id
    and due.organization_id = p_organization_id
    and plan.archived_at is null
  for update of due;
  if not found then
    raise exception 'DUE_NOT_FOUND' using errcode = 'P0001';
  end if;
  if due_row.amount_minor = 0 and due_row.waived_reason is not null then
    raise exception 'DUE_ALREADY_WAIVED' using errcode = 'P0001';
  end if;

  select coalesce(sum(payment.amount_minor), 0)::bigint into active_paid
  from public.contribution_payments payment
  where payment.organization_id = p_organization_id
    and payment.due_id = p_due_id
    and payment.voided_at is null;
  if active_paid > 0 then
    raise exception 'DUE_HAS_ACTIVE_PAYMENTS' using errcode = 'P0001';
  end if;

  update public.contribution_dues
  set amount_minor = 0,
      waived_reason = btrim(p_reason)
  where id = p_due_id and organization_id = p_organization_id;
end;
$$;

create or replace function public.reduce_contribution_due(
  p_organization_id text,
  p_due_id uuid,
  p_amount_minor bigint,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = public, app_private, pg_catalog
as $$
declare
  due_row public.contribution_dues%rowtype;
  active_paid bigint;
begin
  if p_organization_id is distinct from app_private.current_organization_id()
    or not app_private.has_role(p_organization_id, array['admin', 'supervisor']::public.app_role[]) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if p_due_id is null or p_amount_minor is null or p_amount_minor < 0
    or length(btrim(coalesce(p_reason, ''))) not between 1 and 500 then
    raise exception 'INVALID_DUE_AMOUNT' using errcode = 'P0001';
  end if;

  select due.* into due_row
  from public.contribution_dues due
  join public.contribution_plans plan
    on plan.id = due.plan_id
   and plan.organization_id = due.organization_id
  where due.id = p_due_id
    and due.organization_id = p_organization_id
    and plan.archived_at is null
  for update of due;
  if not found then
    raise exception 'DUE_NOT_FOUND' using errcode = 'P0001';
  end if;
  if p_amount_minor >= due_row.amount_minor then
    raise exception 'INVALID_DUE_AMOUNT' using errcode = 'P0001';
  end if;

  select coalesce(sum(payment.amount_minor), 0)::bigint into active_paid
  from public.contribution_payments payment
  where payment.organization_id = p_organization_id
    and payment.due_id = p_due_id
    and payment.voided_at is null;
  if p_amount_minor < active_paid then
    raise exception 'DUE_AMOUNT_BELOW_PAID' using errcode = 'P0001';
  end if;

  update public.contribution_dues
  set amount_minor = p_amount_minor,
      waived_reason = btrim(p_reason)
  where id = p_due_id and organization_id = p_organization_id;
end;
$$;

create or replace function public.archive_contribution_plan(
  p_organization_id text,
  p_plan_id uuid
)
returns void
language plpgsql
security definer
set search_path = public, app_private, pg_catalog
as $$
begin
  if p_organization_id is distinct from app_private.current_organization_id()
    or not app_private.has_role(p_organization_id, array['admin', 'supervisor']::public.app_role[]) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if p_plan_id is null then
    raise exception 'PLAN_NOT_FOUND' using errcode = 'P0001';
  end if;

  update public.contribution_plans
  set archived_at = now()
  where id = p_plan_id
    and organization_id = p_organization_id
    and archived_at is null;
  if not found then
    raise exception 'PLAN_NOT_FOUND' using errcode = 'P0001';
  end if;
end;
$$;

create or replace function public.list_contribution_members(p_organization_id text)
returns table (clerk_user_id text, display_name text, role public.app_role)
language plpgsql
stable
security definer
set search_path = public, app_private, pg_catalog
as $$
begin
  if p_organization_id is distinct from app_private.current_organization_id()
    or not app_private.has_role(p_organization_id, array['admin', 'supervisor']::public.app_role[]) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  return query
  select membership.clerk_user_id,
         coalesce(nullif(btrim(profile.display_name), ''), profile.email, 'Unbekannt')::text,
         membership.role
  from public.committee_memberships membership
  left join public.profiles profile on profile.clerk_user_id = membership.clerk_user_id
  where membership.organization_id = p_organization_id
    and membership.status = 'active'
    and membership.role in ('student', 'supervisor', 'admin')
  order by coalesce(nullif(btrim(profile.display_name), ''), profile.email, membership.clerk_user_id);
end;
$$;

create or replace function public.contribution_status(p_organization_id text)
returns table (
  due_id uuid,
  plan_id uuid,
  plan_title text,
  plan_description text,
  plan_amount_minor bigint,
  clerk_user_id text,
  person_name text,
  due_amount_minor bigint,
  due_on date,
  waived_reason text,
  paid_amount_minor bigint,
  open_amount_minor bigint,
  status text
)
language plpgsql
stable
security definer
set search_path = public, app_private, pg_catalog
as $$
declare
  berlin_today date := (now() at time zone 'Europe/Berlin')::date;
  committee_access boolean;
begin
  if p_organization_id is distinct from app_private.current_organization_id()
    or not app_private.has_role(p_organization_id, array['student', 'supervisor', 'admin']::public.app_role[]) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  committee_access := app_private.has_role(p_organization_id, array['admin', 'supervisor']::public.app_role[]);

  return query
  select due.id,
         plan.id,
         plan.title,
         plan.description,
         plan.amount_minor,
         due.clerk_user_id,
         coalesce(nullif(btrim(profile.display_name), ''), 'Unbekannt')::text,
         due.amount_minor,
         plan.due_on,
         due.waived_reason,
         payment_total.paid_amount_minor,
         greatest(0::bigint, due.amount_minor - payment_total.paid_amount_minor),
         case
           when due.amount_minor = 0 and due.waived_reason is not null then 'erlassen'
           when payment_total.paid_amount_minor >= due.amount_minor then 'bezahlt'
           when plan.due_on < berlin_today then 'überfällig'
           when payment_total.paid_amount_minor > 0 then 'teilweise'
           else 'offen'
         end::text
  from public.contribution_dues due
  join public.contribution_plans plan
    on plan.id = due.plan_id
   and plan.organization_id = due.organization_id
  left join public.profiles profile on profile.clerk_user_id = due.clerk_user_id
  cross join lateral (
    select coalesce(sum(payment.amount_minor) filter (where payment.voided_at is null), 0)::bigint as paid_amount_minor
    from public.contribution_payments payment
    where payment.organization_id = due.organization_id
      and payment.due_id = due.id
  ) payment_total
  where due.organization_id = p_organization_id
    and plan.archived_at is null
    and (committee_access or due.clerk_user_id = app_private.current_clerk_user_id())
  order by plan.due_on, plan.created_at desc, person_name;
end;
$$;

revoke all on function public.create_contribution_plan(text, text, text, bigint, date, boolean) from public, anon;
revoke all on function public.add_contribution_due(text, uuid, text, bigint, text) from public, anon;
revoke all on function public.record_contribution_payment(text, uuid, bigint, date, text, text, text) from public, anon;
revoke all on function public.void_contribution_payment(text, uuid, text) from public, anon;
revoke all on function public.waive_contribution_due(text, uuid, text) from public, anon;
revoke all on function public.reduce_contribution_due(text, uuid, bigint, text) from public, anon;
revoke all on function public.archive_contribution_plan(text, uuid) from public, anon;
revoke all on function public.list_contribution_members(text) from public, anon;
revoke all on function public.contribution_status(text) from public, anon;

grant execute on function public.create_contribution_plan(text, text, text, bigint, date, boolean) to authenticated;
grant execute on function public.add_contribution_due(text, uuid, text, bigint, text) to authenticated;
grant execute on function public.record_contribution_payment(text, uuid, bigint, date, text, text, text) to authenticated;
grant execute on function public.void_contribution_payment(text, uuid, text) to authenticated;
grant execute on function public.waive_contribution_due(text, uuid, text) to authenticated;
grant execute on function public.reduce_contribution_due(text, uuid, bigint, text) to authenticated;
grant execute on function public.archive_contribution_plan(text, uuid) to authenticated;
grant execute on function public.list_contribution_members(text) to authenticated;
grant execute on function public.contribution_status(text) to authenticated;

commit;

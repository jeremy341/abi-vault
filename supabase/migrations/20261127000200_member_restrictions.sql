-- Admin area: locking and banning members, and an audit log that names who did what.

begin;

-- ---------------------------------------------------------------- audit authors
-- The old setting "request.jwt.claim.sub" is no longer filled in, so every audit
-- row had an empty author. Read the signed-in user the same way the policies do.
create or replace function app_private.write_audit_log()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  old_json jsonb := case when tg_op = 'INSERT' then null else to_jsonb(old) end;
  new_json jsonb := case when tg_op = 'DELETE' then null else to_jsonb(new) end;
  row_json jsonb := coalesce(new_json, old_json);
  action_name text;
begin
  action_name := case
    when tg_op = 'INSERT' then 'INSERT'
    when tg_op = 'DELETE' then 'DELETE'
    when tg_table_name = 'transactions'
      and new_json ->> 'status' = 'soft_deleted'
      and old_json ->> 'status' <> 'soft_deleted' then 'SOFT_DELETE'
    else 'UPDATE'
  end;

  insert into public.audit_logs (
    organization_id, table_name, record_id, action, old_values, new_values,
    actor_clerk_user_id, reason
  ) values (
    row_json ->> 'organization_id',
    tg_table_name,
    coalesce(row_json ->> 'id', ''),
    action_name,
    old_json,
    new_json,
    nullif(app_private.current_clerk_user_id(), ''),
    nullif(current_setting('app.audit_reason', true), '')
  );

  return coalesce(new, old);
end;
$$;

create or replace function app_private.write_bank_connection_audit_log()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  secrets constant text[] := array[
    'session_id_encrypted', 'pending_state_hash', 'pending_nonce_hash', 'pending_state_expires_at'
  ];
  old_json jsonb := case when tg_op = 'INSERT' then null else to_jsonb(old) - secrets end;
  new_json jsonb := case when tg_op = 'DELETE' then null else to_jsonb(new) - secrets end;
  row_json jsonb := coalesce(new_json, old_json);
begin
  insert into public.audit_logs (
    organization_id, table_name, record_id, action, old_values, new_values,
    actor_clerk_user_id, reason
  ) values (
    row_json ->> 'organization_id',
    tg_table_name,
    coalesce(row_json ->> 'id', ''),
    tg_op,
    old_json,
    new_json,
    nullif(app_private.current_clerk_user_id(), ''),
    nullif(current_setting('app.audit_reason', true), '')
  );
  return coalesce(new, old);
end;
$$;

-- ---------------------------------------------------------------- restrictions
-- A table of its own: sign-in sync, invite links and the Clerk webhook set
-- memberships back to "active", and must not be able to lift a lock or a ban.
create table if not exists public.member_restrictions (
  id uuid primary key default gen_random_uuid(),
  organization_id text not null references public.committees(organization_id) on delete cascade,
  clerk_user_id text not null references public.profiles(clerk_user_id) on delete restrict,
  kind text not null check (kind in ('locked', 'banned')),
  reason text not null check (length(btrim(reason)) between 1 and 500),
  until_at timestamptz,
  created_by text not null references public.profiles(clerk_user_id) on delete restrict,
  created_at timestamptz not null default now(),
  lifted_by text references public.profiles(clerk_user_id) on delete set null,
  lifted_at timestamptz,
  lift_reason text check (lift_reason is null or length(lift_reason) <= 500),
  check (kind = 'locked' or until_at is null)
);

create unique index if not exists member_restrictions_one_open
  on public.member_restrictions (organization_id, clerk_user_id)
  where lifted_at is null;

alter table public.member_restrictions enable row level security;
revoke all on public.member_restrictions from anon, authenticated;
grant select on public.member_restrictions to authenticated;
grant all on public.member_restrictions to service_role;

create or replace function app_private.is_restricted(target_organization_id text, target_user_id text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select exists (
    select 1 from public.member_restrictions restriction
    where restriction.organization_id = target_organization_id
      and restriction.clerk_user_id = target_user_id
      and restriction.lifted_at is null
      and (restriction.until_at is null or restriction.until_at > now())
  );
$$;

-- Every policy and every command asks one of these two functions.
create or replace function app_private.is_member(target_organization_id text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select exists (
    select 1
    from public.committee_memberships membership
    join public.profiles profile on profile.clerk_user_id = membership.clerk_user_id
    where membership.organization_id = target_organization_id
      and membership.clerk_user_id = app_private.current_clerk_user_id()
      and membership.status = 'active'
      and profile.status = 'active'
  ) and not app_private.is_restricted(target_organization_id, app_private.current_clerk_user_id());
$$;

create or replace function app_private.has_role(
  target_organization_id text,
  allowed_roles public.app_role[]
)
returns boolean
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select exists (
    select 1
    from public.committee_memberships membership
    join public.profiles profile on profile.clerk_user_id = membership.clerk_user_id
    where membership.organization_id = target_organization_id
      and membership.clerk_user_id = app_private.current_clerk_user_id()
      and membership.status = 'active'
      and profile.status = 'active'
      and membership.role = any(allowed_roles)
  ) and not app_private.is_restricted(target_organization_id, app_private.current_clerk_user_id());
$$;

drop policy if exists member_restrictions_admin_select on public.member_restrictions;
create policy member_restrictions_admin_select on public.member_restrictions
  for select to authenticated
  using (
    organization_id = app_private.current_organization_id()
    and app_private.has_role(organization_id, array['admin']::public.app_role[])
  );

drop trigger if exists member_restrictions_audit on public.member_restrictions;
create trigger member_restrictions_audit
after insert or update or delete on public.member_restrictions
for each row execute function app_private.write_audit_log();

-- A restricted person may learn that, and why, about themselves only.
create or replace function public.my_restriction(p_organization_id text)
returns table (kind text, reason text, until_at timestamptz)
language sql
stable
security definer
set search_path = public, app_private, pg_catalog
as $$
  select restriction.kind, restriction.reason, restriction.until_at
  from public.member_restrictions restriction
  where restriction.organization_id = p_organization_id
    and p_organization_id = app_private.current_organization_id()
    and restriction.clerk_user_id = app_private.current_clerk_user_id()
    and restriction.lifted_at is null
    and (restriction.until_at is null or restriction.until_at > now());
$$;

-- Admins who can actually act: active, and neither locked nor banned.
create or replace function app_private.usable_admin_count(target_organization_id text, except_user_id text)
returns integer
language sql
stable
security definer
set search_path = public, app_private, pg_catalog
as $$
  select count(*)::integer
  from public.committee_memberships membership
  join public.profiles profile on profile.clerk_user_id = membership.clerk_user_id
  where membership.organization_id = target_organization_id
    and membership.status = 'active'
    and membership.role = 'admin'
    and profile.status = 'active'
    and membership.clerk_user_id is distinct from except_user_id
    and not app_private.is_restricted(target_organization_id, membership.clerk_user_id);
$$;

create or replace function public.restrict_member(
  p_organization_id text,
  p_clerk_user_id text,
  p_kind text,
  p_reason text,
  p_until timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = public, app_private, pg_catalog
as $$
declare
  target_role public.app_role;
  restriction_id uuid;
begin
  if p_organization_id is distinct from app_private.current_organization_id()
    or not app_private.has_role(p_organization_id, array['admin']::public.app_role[]) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if p_clerk_user_id = app_private.current_clerk_user_id() then
    raise exception 'SELF_RESTRICTION_NOT_ALLOWED' using errcode = '55000';
  end if;
  if p_kind not in ('locked', 'banned') or length(btrim(coalesce(p_reason, ''))) not between 1 and 500
    or (p_until is not null and (p_kind <> 'locked' or p_until <= now())) then
    raise exception 'INVALID_RESTRICTION' using errcode = '22023';
  end if;

  -- Two admins restricting each other at the same moment must not both succeed.
  perform pg_advisory_xact_lock(hashtext('member-admin:' || p_organization_id));

  select role into target_role
  from public.committee_memberships
  where organization_id = p_organization_id and clerk_user_id = p_clerk_user_id;
  if target_role is null then
    raise exception 'MEMBERSHIP_NOT_FOUND' using errcode = '23503';
  end if;
  if not app_private.has_role(p_organization_id, array['admin']::public.app_role[]) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if target_role = 'admin' and app_private.usable_admin_count(p_organization_id, p_clerk_user_id) < 1 then
    raise exception 'LAST_ADMIN_REQUIRED' using errcode = '55000';
  end if;

  perform set_config('app.audit_reason', btrim(p_reason), true);
  update public.member_restrictions
  set lifted_at = now(), lifted_by = app_private.current_clerk_user_id(), lift_reason = 'Durch eine neue Maßnahme ersetzt'
  where organization_id = p_organization_id and clerk_user_id = p_clerk_user_id and lifted_at is null;

  insert into public.member_restrictions (organization_id, clerk_user_id, kind, reason, until_at, created_by)
  values (p_organization_id, p_clerk_user_id, p_kind, btrim(p_reason), p_until, app_private.current_clerk_user_id())
  returning id into restriction_id;
  return restriction_id;
end;
$$;

create or replace function public.lift_member_restriction(
  p_organization_id text,
  p_clerk_user_id text,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = public, app_private, pg_catalog
as $$
begin
  if p_organization_id is distinct from app_private.current_organization_id()
    or not app_private.has_role(p_organization_id, array['admin']::public.app_role[]) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if length(btrim(coalesce(p_reason, ''))) not between 1 and 500 then
    raise exception 'INVALID_RESTRICTION' using errcode = '22023';
  end if;

  perform set_config('app.audit_reason', btrim(p_reason), true);
  update public.member_restrictions
  set lifted_at = now(), lifted_by = app_private.current_clerk_user_id(), lift_reason = btrim(p_reason)
  where organization_id = p_organization_id and clerk_user_id = p_clerk_user_id and lifted_at is null;
  if not found then
    raise exception 'RESTRICTION_NOT_FOUND' using errcode = '23503';
  end if;
end;
$$;

-- ---------------------------------------------------------------- last admin
-- A locked or banned admin no longer counts as the admin who has to remain.
create or replace function public.update_member_role(
  p_organization_id text,
  p_clerk_user_id text,
  p_role public.app_role,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = public, app_private, pg_catalog
as $$
declare
  previous_role public.app_role;
begin
  if p_organization_id <> app_private.current_organization_id()
    or not app_private.has_role(p_organization_id, array['admin']::public.app_role[]) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if length(btrim(coalesce(p_reason, ''))) = 0 then
    raise exception 'ROLE_CHANGE_REASON_REQUIRED' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtext('member-admin:' || p_organization_id));

  select role into previous_role
  from public.committee_memberships
  where organization_id = p_organization_id
    and clerk_user_id = p_clerk_user_id
    and status = 'active';
  if previous_role is null then raise exception 'MEMBERSHIP_NOT_FOUND' using errcode = '23503'; end if;

  if previous_role = 'admin' and p_role <> 'admin'
    and app_private.usable_admin_count(p_organization_id, p_clerk_user_id) < 1 then
    raise exception 'LAST_ADMIN_REQUIRED' using errcode = '55000';
  end if;

  perform set_config('app.audit_reason', btrim(p_reason), true);
  update public.committee_memberships
  set role = p_role,
      clerk_role = case p_role
        when 'admin' then 'org:admin'
        when 'supervisor' then 'org:member'
        else null
      end,
      updated_at = now()
  where organization_id = p_organization_id
    and clerk_user_id = p_clerk_user_id;
end;
$$;

create or replace function public.remove_member(
  p_organization_id text,
  p_clerk_user_id text,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = public, app_private, pg_catalog
as $$
declare
  target_role public.app_role;
  target_status public.membership_status;
begin
  if p_organization_id <> app_private.current_organization_id()
    or not app_private.has_role(p_organization_id, array['admin']::public.app_role[]) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if p_clerk_user_id is null or length(btrim(coalesce(p_reason, ''))) = 0 then
    raise exception 'MEMBER_REMOVAL_REASON_REQUIRED' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtext('member-admin:' || p_organization_id));

  select role, status
  into target_role, target_status
  from public.committee_memberships
  where organization_id = p_organization_id
    and clerk_user_id = p_clerk_user_id;
  if target_role is null then raise exception 'MEMBERSHIP_NOT_FOUND' using errcode = '23503'; end if;
  if target_status = 'removed' then return; end if;

  if target_role = 'admin' and app_private.usable_admin_count(p_organization_id, p_clerk_user_id) < 1 then
    raise exception 'LAST_ADMIN_REQUIRED' using errcode = '55000';
  end if;

  perform set_config('app.audit_reason', btrim(p_reason), true);
  update public.committee_memberships
  set status = 'removed', updated_at = now()
  where organization_id = p_organization_id
    and clerk_user_id = p_clerk_user_id;
end;
$$;

-- ---------------------------------------------------------------- accountability
-- What each member has recorded. Counted here, so a long ledger is never cut off.
create or replace function public.member_activity(p_organization_id text)
returns table (
  clerk_user_id text,
  bookings integer,
  receipts integer,
  cash_counts integer,
  last_activity_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public, app_private, pg_catalog
as $$
begin
  if p_organization_id is distinct from app_private.current_organization_id()
    or not app_private.has_role(p_organization_id, array['admin']::public.app_role[]) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  return query
  with entries as (
    select item.created_by as person, 'booking' as source, item.created_at
    from public.transactions item
    where item.organization_id = p_organization_id
      and item.status = 'posted' and item.deleted_at is null and item.superseded_at is null
      and (item.correction_role is null or item.correction_role <> 'reversal')
    union all
    select item.uploaded_by, 'receipt', item.created_at
    from public.receipts item
    where item.organization_id = p_organization_id and item.archived_at is null
    union all
    select item.counted_by, 'count', item.created_at
    from public.cash_counts item
    where item.organization_id = p_organization_id
  )
  select
    entries.person,
    (count(*) filter (where entries.source = 'booking'))::integer,
    (count(*) filter (where entries.source = 'receipt'))::integer,
    (count(*) filter (where entries.source = 'count'))::integer,
    max(entries.created_at)
  from entries
  group by entries.person;
end;
$$;

revoke all on function public.member_activity(text) from public, anon;
grant execute on function public.member_activity(text) to authenticated;

grant execute on function app_private.is_restricted(text, text) to authenticated, service_role;
revoke all on function public.my_restriction(text) from public, anon;
revoke all on function public.restrict_member(text, text, text, text, timestamptz) from public, anon;
revoke all on function public.lift_member_restriction(text, text, text) from public, anon;
grant execute on function public.my_restriction(text) to authenticated;
grant execute on function public.restrict_member(text, text, text, text, timestamptz) to authenticated;
grant execute on function public.lift_member_restriction(text, text, text) to authenticated;

commit;

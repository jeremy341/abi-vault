begin;

alter table public.cash_counts
  add column if not exists confirmed_by text references public.profiles(clerk_user_id) on delete set null,
  add column if not exists confirmed_at timestamptz,
  add column if not exists confirmation_note text,
  add column if not exists confirmation_exception boolean not null default false;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.cash_counts'::regclass
      and conname = 'cash_counts_confirmation_note_length_check'
  ) then
    alter table public.cash_counts
      add constraint cash_counts_confirmation_note_length_check
      check (confirmation_note is null or length(confirmation_note) <= 500);
  end if;
end;
$$;

-- The guard trigger accepts a confirmation write only while the RPC has issued
-- a private, transaction-scoped authorization for that exact count and actor.
create table if not exists app_private.cash_count_confirmation_authorizations (
  backend_pid integer not null,
  transaction_id bigint not null,
  count_id uuid not null,
  confirmer_clerk_user_id text not null,
  primary key (backend_pid, transaction_id, count_id)
);
revoke all on app_private.cash_count_confirmation_authorizations from public, anon, authenticated;

create or replace function app_private.guard_cash_count_confirmation()
returns trigger
language plpgsql
security definer
set search_path = public, app_private, pg_catalog
as $$
begin
  if not exists (
    select 1
    from app_private.cash_count_confirmation_authorizations confirmation_permit
    where confirmation_permit.backend_pid = pg_backend_pid()
      and confirmation_permit.transaction_id = txid_current()
      and confirmation_permit.count_id = old.id
      and confirmation_permit.confirmer_clerk_user_id = app_private.current_clerk_user_id()
  ) then
    raise exception 'CASH_COUNT_CONFIRMATION_IMMUTABLE' using errcode = '55000';
  end if;
  return new;
end;
$$;

revoke all on function app_private.guard_cash_count_confirmation() from public, anon, authenticated;
drop trigger if exists cash_counts_confirmation_guard on public.cash_counts;
create trigger cash_counts_confirmation_guard
before update of confirmed_by, confirmed_at, confirmation_note, confirmation_exception
on public.cash_counts
for each row execute function app_private.guard_cash_count_confirmation();

-- Counts remain read-only for authenticated clients; the existing SELECT policy
-- is retained and no UPDATE policy is created.
revoke insert, update, delete on public.cash_counts from anon, authenticated;
grant select on public.cash_counts to authenticated;

create or replace function public.confirm_cash_count(
  p_organization_id text,
  p_count_id uuid,
  p_note text
)
returns uuid
language plpgsql
security definer
set search_path = public, app_private, pg_catalog
as $$
declare
  cash_count public.cash_counts%rowtype;
  confirm_threshold bigint;
  confirmer text;
  is_exception boolean;
begin
  if p_organization_id is distinct from app_private.current_organization_id()
    or not app_private.has_role(p_organization_id, array['admin', 'supervisor']::public.app_role[]) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  confirmer := app_private.current_clerk_user_id();
  if confirmer is null then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if length(btrim(coalesce(p_note, ''))) > 500 then
    raise exception 'INVALID_CONFIRMATION_NOTE' using errcode = '22023';
  end if;

  select * into cash_count
  from public.cash_counts
  where id = p_count_id
    and organization_id = p_organization_id
  for update;
  if not found then
    raise exception 'CASH_COUNT_NOT_FOUND' using errcode = 'P0002';
  end if;
  if cash_count.confirmed_at is not null or cash_count.confirmed_by is not null then
    raise exception 'NOT_CONFIRMABLE' using errcode = '55000';
  end if;

  select controls.cash_count_confirm_above_minor
  into confirm_threshold
  from app_private.finance_control(p_organization_id) controls;

  if confirm_threshold is null
    or not (
      cash_count.counted_amount_minor > confirm_threshold
      or cash_count.difference_minor <> 0
    ) then
    raise exception 'NOT_CONFIRMABLE' using errcode = '55000';
  end if;

  is_exception := confirmer = cash_count.counted_by
    and not app_private.has_second_reviewer(p_organization_id, cash_count.counted_by);
  if confirmer = cash_count.counted_by and not is_exception then
    raise exception 'FOUR_EYES_REQUIRED' using errcode = '55000';
  end if;

  perform set_config(
    'app.audit_reason',
    case when is_exception
      then 'Ausnahme: keine zweite prüfberechtigte Person'
      else coalesce(nullif(btrim(p_note), ''), 'Kassensturz bestätigt')
    end,
    true
  );

  insert into app_private.cash_count_confirmation_authorizations (
    backend_pid, transaction_id, count_id, confirmer_clerk_user_id
  ) values (pg_backend_pid(), txid_current(), cash_count.id, confirmer);

  update public.cash_counts
  set confirmed_by = confirmer,
      confirmed_at = now(),
      confirmation_note = nullif(btrim(p_note), ''),
      confirmation_exception = is_exception
  where id = cash_count.id
    and organization_id = p_organization_id;

  delete from app_private.cash_count_confirmation_authorizations confirmation_permit
  where confirmation_permit.backend_pid = pg_backend_pid()
    and confirmation_permit.transaction_id = txid_current()
    and confirmation_permit.count_id = cash_count.id;

  return cash_count.id;
end;
$$;

drop function if exists public.list_cash_counts_with_status(text);
create function public.list_cash_counts_with_status(p_organization_id text)
returns table (
  id uuid,
  wallet_id uuid,
  wallet_name text,
  counted_amount_minor bigint,
  book_amount_minor bigint,
  difference_minor bigint,
  counted_by text,
  counter_name text,
  note text,
  created_at timestamptz,
  confirmed_by text,
  confirmer_name text,
  confirmed_at timestamptz,
  confirmation_note text,
  confirmation_exception boolean,
  status text,
  can_confirm boolean,
  is_counter boolean
)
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
  with controls as (
    select finance.cash_count_confirm_above_minor as confirm_threshold
    from app_private.finance_control(p_organization_id) finance
  ), counts as (
    select
      cash_count.*,
      (
        controls.confirm_threshold is not null
        and (
          cash_count.counted_amount_minor > controls.confirm_threshold
          or cash_count.difference_minor <> 0
        )
      ) as needs_confirmation
    from public.cash_counts cash_count
    cross join controls
    where cash_count.organization_id = p_organization_id
  )
  select
    cash_count.id,
    cash_count.wallet_id,
    wallet.name,
    cash_count.counted_amount_minor,
    cash_count.book_amount_minor,
    cash_count.difference_minor,
    cash_count.counted_by,
    coalesce(
      nullif(btrim(counter.display_name), ''),
      nullif(btrim(counter.email), ''),
      nullif(btrim(cash_count.counted_by_name), ''),
      'Unbekannt'
    ),
    cash_count.note,
    cash_count.created_at,
    cash_count.confirmed_by,
    case
      when cash_count.confirmed_by is null then null
      else coalesce(nullif(btrim(confirmer.display_name), ''), nullif(btrim(confirmer.email), ''), 'Unbekannt')
    end,
    cash_count.confirmed_at,
    cash_count.confirmation_note,
    cash_count.confirmation_exception,
    case
      when cash_count.confirmation_exception then 'confirmed_by_exception'
      when cash_count.confirmed_at is not null then 'confirmed'
      when cash_count.needs_confirmation then 'pending'
      else 'not_needed'
    end,
    cash_count.needs_confirmation
      and cash_count.confirmed_at is null
      and (
        app_private.current_clerk_user_id() <> cash_count.counted_by
        or not app_private.has_second_reviewer(p_organization_id, cash_count.counted_by)
      ),
    app_private.current_clerk_user_id() = cash_count.counted_by
  from counts cash_count
  left join public.wallets wallet on wallet.id = cash_count.wallet_id
  left join public.profiles counter on counter.clerk_user_id = cash_count.counted_by
  left join public.profiles confirmer on confirmer.clerk_user_id = cash_count.confirmed_by
  order by cash_count.created_at desc, cash_count.id;
end;
$$;

create or replace function app_private.unconfirmed_cash_counts(
  p_organization_id text,
  p_from date,
  p_to date
)
returns bigint
language plpgsql
stable
security definer
set search_path = public, app_private, pg_catalog
as $$
declare
  pending_count bigint;
begin
  if p_organization_id is distinct from app_private.current_organization_id()
    or not app_private.has_role(p_organization_id, array['admin', 'supervisor']::public.app_role[]) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  if p_from is null or p_to is null or p_from > p_to then
    return 0;
  end if;

  select count(*)::bigint
  into pending_count
  from public.cash_counts cash_count
  cross join lateral app_private.finance_control(p_organization_id) controls
  where cash_count.organization_id = p_organization_id
    and cash_count.created_at::date between p_from and p_to
    and cash_count.confirmed_at is null
    and not cash_count.confirmation_exception
    and controls.cash_count_confirm_above_minor is not null
    and (
      cash_count.counted_amount_minor > controls.cash_count_confirm_above_minor
      or cash_count.difference_minor <> 0
    );

  return pending_count;
end;
$$;

revoke all on function public.confirm_cash_count(text, uuid, text) from public, anon;
revoke all on function public.list_cash_counts_with_status(text) from public, anon;
revoke all on function app_private.unconfirmed_cash_counts(text, date, date) from public, anon;
grant execute on function public.confirm_cash_count(text, uuid, text) to authenticated;
grant execute on function public.list_cash_counts_with_status(text) to authenticated;
grant execute on function app_private.unconfirmed_cash_counts(text, date, date) to authenticated;

commit;

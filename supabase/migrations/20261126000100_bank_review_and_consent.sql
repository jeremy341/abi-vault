-- Bankverbindungen: recorded consent, accepting a suggestion into the ledger,
-- and keeping session secrets out of the audit log.

begin;

alter table public.bank_connections
  add column if not exists consented_by text references public.profiles(clerk_user_id) on delete set null,
  add column if not exists consented_at timestamptz,
  add column if not exists consent_text_version text
    check (consent_text_version is null or length(consent_text_version) <= 40);

alter table public.bank_transactions
  add column if not exists booking_key text
    check (booking_key is null or booking_key ~ '^bank:[0-9a-f]{64}$'),
  add column if not exists booking_transaction_id uuid
    references public.transactions(id) on delete set null;

-- The audit log keeps who connected and revoked what, and must not keep the
-- session secret or the one-time consent hashes of a removed connection.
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
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    nullif(current_setting('app.audit_reason', true), '')
  );
  return coalesce(new, old);
end;
$$;

drop trigger if exists bank_connections_audit on public.bank_connections;
create trigger bank_connections_audit
after insert or update or delete on public.bank_connections
for each row execute function app_private.write_bank_connection_audit_log();

update public.audit_logs
set old_values = old_values - array['session_id_encrypted', 'pending_state_hash', 'pending_nonce_hash', 'pending_state_expires_at'],
    new_values = new_values - array['session_id_encrypted', 'pending_state_hash', 'pending_nonce_hash', 'pending_state_expires_at']
where table_name = 'bank_connections';

-- Accepting a suggestion creates an ordinary manual booking in a register the
-- reviewer chooses. The caller becomes its author. Both steps happen together.
create or replace function public.accept_bank_suggestion(
  p_organization_id text,
  p_bank_transaction_id uuid,
  p_title text,
  p_category_id uuid,
  p_wallet_id uuid,
  p_booked_at date
)
returns uuid
language plpgsql
security definer
set search_path = public, app_private, pg_catalog
as $$
declare
  suggestion public.bank_transactions%rowtype;
  booking_type public.transaction_type;
  booking_period_id uuid;
  booking_period_status public.period_status;
  booking_id uuid;
begin
  if p_organization_id is distinct from app_private.current_organization_id()
    or not app_private.has_role(p_organization_id, array['admin', 'supervisor']::public.app_role[]) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  select * into suggestion
  from public.bank_transactions
  where id = p_bank_transaction_id
    and organization_id = p_organization_id
  for update;
  if not found then
    raise exception 'BANK_SUGGESTION_NOT_FOUND' using errcode = '23503';
  end if;
  if suggestion.review_status <> 'suggested' then
    raise exception 'BANK_SUGGESTION_ALREADY_REVIEWED' using errcode = '55000';
  end if;
  if suggestion.booking_key is null then
    raise exception 'BANK_SUGGESTION_OUTDATED' using errcode = '55000';
  end if;
  if suggestion.currency <> 'EUR' then
    raise exception 'BANK_CURRENCY_UNSUPPORTED' using errcode = '22023';
  end if;
  if suggestion.amount_minor = 0 or p_booked_at is null then
    raise exception 'INVALID_TRANSACTION_DATA' using errcode = '22023';
  end if;

  -- The same bank entry can come back after reconnecting the account.
  if exists (
    select 1 from public.transactions
    where organization_id = p_organization_id
      and idempotency_key = suggestion.booking_key
  ) then
    raise exception 'BANK_ENTRY_ALREADY_BOOKED' using errcode = '23505';
  end if;

  if not exists (
    select 1 from public.wallets
    where id = p_wallet_id
      and organization_id = p_organization_id
      and type = 'cash'
      and status = 'active'
  ) then
    raise exception 'CASH_WALLET_NOT_FOUND' using errcode = '23503';
  end if;

  select id, status into booking_period_id, booking_period_status
  from public.accounting_periods
  where organization_id = p_organization_id
    and year = extract(year from p_booked_at)::int
    and month = extract(month from p_booked_at)::int;
  if booking_period_id is null then
    raise exception 'BANK_PERIOD_MISSING' using errcode = '55000';
  end if;
  if booking_period_status <> 'open' then
    raise exception 'PERIOD_NOT_OPEN' using errcode = '55000';
  end if;

  booking_type := case when suggestion.amount_minor > 0 then 'income' else 'expense' end;

  select public.create_manual_transaction(
    p_organization_id,
    abs(suggestion.amount_minor),
    booking_type,
    p_title,
    null,
    p_category_id,
    case when booking_type = 'expense' then p_wallet_id end,
    case when booking_type = 'income' then p_wallet_id end,
    booking_period_id,
    p_booked_at,
    suggestion.booking_key
  ) into booking_id;

  update public.bank_transactions
  set review_status = 'approved',
      booking_transaction_id = booking_id,
      reviewed_by = app_private.current_clerk_user_id(),
      reviewed_at = now(),
      updated_at = now()
  where id = suggestion.id;

  return booking_id;
end;
$$;

revoke all on function public.accept_bank_suggestion(text, uuid, text, uuid, uuid, date) from public, anon;
grant execute on function public.accept_bank_suggestion(text, uuid, text, uuid, uuid, date) to authenticated;

commit;

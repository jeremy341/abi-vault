begin;

-- A period ends at midnight opening the next calendar month in its committee.
create or replace function app_private.accounting_month_ends_at(
  p_organization_id text,
  p_year integer,
  p_month integer
)
returns timestamptz
language plpgsql
stable
set search_path = pg_catalog
as $$
declare
  committee_zone text;
  next_month timestamp;
begin
  select nullif(btrim(committee.timezone), '') into committee_zone
  from public.committees as committee
  where committee.organization_id = p_organization_id;

  next_month := make_date(p_year, p_month, 1) + interval '1 month';
  begin
    return next_month at time zone coalesce(committee_zone, 'Europe/Berlin');
  exception when invalid_parameter_value then
    -- Older rows do not constrain the stored timezone name.
    return next_month at time zone 'Europe/Berlin';
  end;
end;
$$;

revoke all on function app_private.accounting_month_ends_at(text, integer, integer)
  from public, anon, authenticated, service_role;

-- Return the authoritative closing window with the list, without a separate
-- close-check request (and its receipt/transaction reads) for each row.
create or replace function public.list_accounting_periods_with_close_window(
  p_organization_id text
)
returns table (
  id uuid,
  year smallint,
  month smallint,
  status public.period_status,
  locked_at timestamptz,
  locked_by text,
  lock_reason text,
  closes_at timestamptz,
  month_ended boolean
)
language plpgsql
stable
security definer
set search_path = pg_catalog
as $$
begin
  if p_organization_id is distinct from app_private.current_organization_id()
    or not app_private.has_role(p_organization_id, array['admin']::public.app_role[]) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  return query
  select period.id, period.year, period.month, period.status, period.locked_at,
    period.locked_by, period.lock_reason, close_window.ends_at,
    statement_timestamp() >= close_window.ends_at
  from public.accounting_periods as period
  cross join lateral (
    select app_private.accounting_month_ends_at(
      period.organization_id, period.year, period.month
    ) as ends_at
  ) as close_window
  where period.organization_id = p_organization_id
  order by period.year desc, period.month desc;
end;
$$;

revoke all on function public.list_accounting_periods_with_close_window(text)
  from public, anon, authenticated, service_role;
grant execute on function public.list_accounting_periods_with_close_window(text) to authenticated;

create or replace function public.period_close_check(
  p_organization_id text,
  p_period_id uuid
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, app_private, pg_catalog
as $$
declare
  accounting_period public.accounting_periods%rowtype;
  receipt_threshold bigint;
  period_start date;
  period_end date;
  closes_at timestamptz;
  month_ended boolean;
  pending_receipt_count integer;
  pending_receipt_examples uuid[];
  missing_receipt_count integer;
  missing_receipt_examples uuid[];
  pending_bank_suggestion_count integer;
  pending_bank_suggestion_examples uuid[];
begin
  if p_organization_id is distinct from app_private.current_organization_id()
    or not app_private.has_role(p_organization_id, array['admin', 'supervisor']::public.app_role[]) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  select * into accounting_period
  from public.accounting_periods
  where id = p_period_id
    and organization_id = p_organization_id;
  if not found then
    raise exception 'PERIOD_NOT_FOUND' using errcode = '23503';
  end if;

  select finance_control.receipt_required_above_minor
  into receipt_threshold
  from app_private.finance_control(p_organization_id) as finance_control;

  period_start := make_date(accounting_period.year::integer, accounting_period.month::integer, 1);
  period_end := (period_start + interval '1 month')::date;
  closes_at := app_private.accounting_month_ends_at(
    p_organization_id, accounting_period.year, accounting_period.month
  );
  month_ended := statement_timestamp() >= closes_at;

  select
    count(*)::integer,
    coalesce((array_agg(receipt.id order by receipt.created_at desc, receipt.id))[1:3], array[]::uuid[])
  into pending_receipt_count, pending_receipt_examples
  from public.receipts as receipt
  join public.transactions as transaction_item
    on transaction_item.id = receipt.transaction_id
   and transaction_item.organization_id = receipt.organization_id
  where receipt.organization_id = p_organization_id
    and transaction_item.period_id = p_period_id
    and receipt.review_status = 'pending'
    and receipt.archived_at is null
    and transaction_item.status = 'posted'
    and transaction_item.deleted_at is null
    and transaction_item.superseded_at is null
    and (transaction_item.correction_role is null or transaction_item.correction_role <> 'reversal');

  select
    count(*)::integer,
    coalesce((array_agg(transaction_item.id order by transaction_item.booked_at, transaction_item.id))[1:3], array[]::uuid[])
  into missing_receipt_count, missing_receipt_examples
  from public.transactions as transaction_item
  where transaction_item.organization_id = p_organization_id
    and transaction_item.period_id = p_period_id
    and transaction_item.type = 'expense'
    and receipt_threshold is not null
    and transaction_item.amount_minor > receipt_threshold
    and transaction_item.status = 'posted'
    and transaction_item.deleted_at is null
    and transaction_item.superseded_at is null
    and (transaction_item.correction_role is null or transaction_item.correction_role <> 'reversal')
    and not exists (
      select 1
      from public.receipts as receipt
      where receipt.organization_id = p_organization_id
        and receipt.transaction_id = transaction_item.id
        and receipt.review_status = 'approved'
        and receipt.archived_at is null
    );

  select
    count(*)::integer,
    coalesce((array_agg(bank_transaction.id order by bank_transaction.booked_at, bank_transaction.id))[1:3], array[]::uuid[])
  into pending_bank_suggestion_count, pending_bank_suggestion_examples
  from public.bank_transactions as bank_transaction
  where bank_transaction.organization_id = p_organization_id
    and bank_transaction.review_status = 'suggested'
    and bank_transaction.booked_at >= period_start
    and bank_transaction.booked_at < period_end;

  return jsonb_build_object(
    'pendingReceipts', jsonb_build_object(
      'count', pending_receipt_count,
      'examples', to_jsonb(pending_receipt_examples)
    ),
    'missingReceipts', jsonb_build_object(
      'count', missing_receipt_count,
      'examples', to_jsonb(missing_receipt_examples)
    ),
    'pendingBankSuggestions', jsonb_build_object(
      'count', pending_bank_suggestion_count,
      'examples', to_jsonb(pending_bank_suggestion_examples)
    ),
    'closesAt', closes_at,
    'monthEnded', month_ended,
    'canLock', month_ended
      and pending_receipt_count = 0
      and missing_receipt_count = 0
      and pending_bank_suggestion_count = 0
  );
end;
$$;

create or replace function public.lock_accounting_period(
  p_organization_id text,
  p_period_id uuid,
  p_reason text,
  p_force boolean default false
)
returns void
language plpgsql
security definer
set search_path = public, app_private, pg_catalog
as $$
declare
  period_status public.period_status;
  close_check jsonb;
  audit_reason text;
begin
  if p_organization_id is distinct from app_private.current_organization_id()
    or not app_private.has_role(p_organization_id, array['admin']::public.app_role[]) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  if length(btrim(coalesce(p_reason, ''))) = 0 then
    raise exception 'LOCK_REASON_REQUIRED' using errcode = '22023';
  end if;
  if coalesce(p_force, false) and length(btrim(p_reason)) < 10 then
    raise exception 'LOCK_REASON_REQUIRED' using errcode = '22023';
  end if;

  select period.status into period_status
  from public.accounting_periods as period
  where period.id = p_period_id
    and period.organization_id = p_organization_id
  for update;
  if not found then
    raise exception 'PERIOD_NOT_FOUND' using errcode = '23503';
  end if;
  if period_status <> 'open' then
    raise exception 'PERIOD_NOT_OPEN' using errcode = '55000';
  end if;

  close_check := public.period_close_check(p_organization_id, p_period_id);
  -- The exception close only bypasses open items, never the month boundary.
  if close_check ->> 'monthEnded' is distinct from 'true' then
    raise exception 'PERIOD_NOT_ENDED' using errcode = '55000';
  end if;
  if not coalesce(p_force, false) and close_check ->> 'canLock' <> 'true' then
    raise exception 'PERIOD_HAS_OPEN_ITEMS'
      using errcode = '55000', detail = close_check::text;
  end if;

  if coalesce(p_force, false) then
    audit_reason := format(
      'Mit offenen Punkten abgeschlossen: %s (pendingReceipts=%s, missingReceipts=%s, pendingBankSuggestions=%s)',
      btrim(p_reason),
      close_check -> 'pendingReceipts' ->> 'count',
      close_check -> 'missingReceipts' ->> 'count',
      close_check -> 'pendingBankSuggestions' ->> 'count'
    );
  else
    audit_reason := btrim(p_reason);
  end if;

  perform set_config('app.audit_reason', audit_reason, true);
  update public.accounting_periods
  set status = 'locked',
      locked_at = now(),
      locked_by = app_private.current_clerk_user_id(),
      lock_reason = btrim(p_reason)
  where id = p_period_id
    and organization_id = p_organization_id
    and status = 'open';
  if not found then
    raise exception 'PERIOD_NOT_OPEN' using errcode = '55000';
  end if;
end;
$$;

commit;

-- Read-only Kassenpruefer access. Finance RLS remains unchanged; auditors read only through these RPCs.

begin;

create or replace function app_private.is_finance_auditor(target_organization_id text)
returns boolean
language sql
stable
security definer
set search_path = public, app_private, pg_catalog
as $$
  select exists (
    select 1
    from public.finance_auditors auditor
    join public.committee_memberships membership
      on membership.organization_id = auditor.organization_id
     and membership.clerk_user_id = auditor.clerk_user_id
     and membership.status = 'active'
     and membership.role = 'student'
    where auditor.organization_id = target_organization_id
      and auditor.clerk_user_id = app_private.current_clerk_user_id()
  );
$$;

create or replace function public.set_finance_auditor(
  p_organization_id text,
  p_clerk_user_id text,
  p_enabled boolean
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

  if p_enabled is null then
    raise exception 'INVALID_AUDITOR_STATE' using errcode = '22023';
  end if;

  if p_enabled and p_clerk_user_id = app_private.current_clerk_user_id() then
    raise exception 'AUDITOR_SELF_APPOINTMENT' using errcode = '42501';
  end if;

  if p_enabled then
    if not exists (
      select 1
      from public.committee_memberships membership
      where membership.organization_id = p_organization_id
        and membership.clerk_user_id = p_clerk_user_id
        and membership.status = 'active'
        and membership.role = 'student'
    ) then
      raise exception 'AUDITOR_MUST_NOT_BOOK' using errcode = '23514';
    end if;

    insert into public.finance_auditors (organization_id, clerk_user_id, created_by)
    values (p_organization_id, p_clerk_user_id, app_private.current_clerk_user_id())
    on conflict (organization_id, clerk_user_id) do nothing;
  else
    delete from public.finance_auditors auditor
    where auditor.organization_id = p_organization_id
      and auditor.clerk_user_id = p_clerk_user_id;
  end if;
end;
$$;

create or replace function public.audit_transactions(
  p_organization_id text,
  p_from date,
  p_to date,
  p_limit integer,
  p_offset integer
)
returns table (
  transaction_id uuid,
  booked_at date,
  title text,
  type public.transaction_type,
  amount_minor bigint,
  category_name text,
  wallet_name text,
  created_by_id text,
  created_by_name text,
  receipt_status text,
  receipt_reviewer_name text,
  corrected boolean,
  archived boolean,
  period_status public.period_status
)
language plpgsql
stable
security definer
set search_path = public, app_private, pg_catalog
as $$
begin
  if p_organization_id is distinct from app_private.current_organization_id()
    or not (
      app_private.has_role(p_organization_id, array['admin']::public.app_role[])
      or app_private.is_finance_auditor(p_organization_id)
    ) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  if p_from is not null and p_to is not null and p_from > p_to then
    raise exception 'INVALID_DATE_RANGE' using errcode = '22023';
  end if;

  return query
  select
    transaction_item.id,
    coalesce(transaction_item.booked_at, transaction_item.value_at, transaction_item.created_at::date),
    transaction_item.title,
    transaction_item.type,
    transaction_item.amount_minor,
    category.name,
    case
      when transaction_item.type = 'transfer' then concat_ws(' → ', from_wallet.name, to_wallet.name)
      else coalesce(to_wallet.name, from_wallet.name)
    end,
    transaction_item.created_by,
    coalesce(nullif(creator.display_name, ''), 'Unbekannt'),
    coalesce(receipt.review_status, 'missing'),
    case when receipt.reviewed_by is null then null
      else coalesce(nullif(reviewer.display_name, ''), 'Unbekannt') end,
    transaction_item.superseded_at is not null or transaction_item.correction_role is not null,
    transaction_item.status = 'soft_deleted' or transaction_item.deleted_at is not null,
    period.status
  from public.transactions transaction_item
  join public.accounting_periods period
    on period.id = transaction_item.period_id
   and period.organization_id = transaction_item.organization_id
  left join public.categories category
    on category.id = transaction_item.category_id
   and category.organization_id = transaction_item.organization_id
  left join public.wallets from_wallet
    on from_wallet.id = transaction_item.from_wallet_id
   and from_wallet.organization_id = transaction_item.organization_id
  left join public.wallets to_wallet
    on to_wallet.id = transaction_item.to_wallet_id
   and to_wallet.organization_id = transaction_item.organization_id
  left join public.profiles creator on creator.clerk_user_id = transaction_item.created_by
  left join lateral (
    select receipt_item.review_status, receipt_item.reviewed_by
    from public.receipts receipt_item
    where receipt_item.organization_id = transaction_item.organization_id
      and receipt_item.transaction_id = transaction_item.id
      and receipt_item.archived_at is null
    order by (receipt_item.review_status = 'approved') desc, receipt_item.created_at desc
    limit 1
  ) receipt on true
  left join public.profiles reviewer on reviewer.clerk_user_id = receipt.reviewed_by
  where transaction_item.organization_id = p_organization_id
    and transaction_item.status in ('posted', 'soft_deleted')
    and (p_from is null or coalesce(transaction_item.booked_at, transaction_item.value_at, transaction_item.created_at::date) >= p_from)
    and (p_to is null or coalesce(transaction_item.booked_at, transaction_item.value_at, transaction_item.created_at::date) <= p_to)
  order by coalesce(transaction_item.booked_at, transaction_item.value_at, transaction_item.created_at::date) desc,
    transaction_item.created_at desc
  limit least(greatest(coalesce(p_limit, 50), 1), 200)
  offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

create or replace function public.audit_receipts(
  p_organization_id text,
  p_status text,
  p_limit integer,
  p_offset integer
)
returns table (
  receipt_id uuid,
  file_name text,
  review_status text,
  uploaded_by_name text,
  reviewed_by_name text,
  uploaded_at timestamptz,
  reviewed_at timestamptz,
  archived boolean,
  same_person_approval boolean
)
language plpgsql
stable
security definer
set search_path = public, app_private, pg_catalog
as $$
begin
  if p_organization_id is distinct from app_private.current_organization_id()
    or not (
      app_private.has_role(p_organization_id, array['admin']::public.app_role[])
      or app_private.is_finance_auditor(p_organization_id)
    ) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  if p_status is not null and p_status not in ('pending', 'approved', 'rejected') then
    raise exception 'INVALID_RECEIPT_STATUS' using errcode = '22023';
  end if;

  return query
  select
    receipt.id,
    receipt.file_name,
    receipt.review_status,
    coalesce(nullif(uploader.display_name, ''), 'Unbekannt'),
    case when receipt.reviewed_by is null then null
      else coalesce(nullif(reviewer.display_name, ''), 'Unbekannt') end,
    receipt.created_at,
    receipt.reviewed_at,
    receipt.archived_at is not null,
    receipt.review_status = 'approved' and receipt.uploaded_by = receipt.reviewed_by
  from public.receipts receipt
  left join public.profiles uploader on uploader.clerk_user_id = receipt.uploaded_by
  left join public.profiles reviewer on reviewer.clerk_user_id = receipt.reviewed_by
  where receipt.organization_id = p_organization_id
    and (p_status is null or receipt.review_status = p_status)
  order by receipt.created_at desc, receipt.id desc
  limit least(greatest(coalesce(p_limit, 50), 1), 200)
  offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

create or replace function public.audit_overview(p_organization_id text)
returns table (
  bookings_count bigint,
  income_total_minor bigint,
  expense_total_minor bigint,
  pending_receipts_count bigint,
  approved_receipts_count bigint,
  rejected_receipts_count bigint,
  bookings_without_approved_receipt_count bigint,
  open_periods_count bigint,
  locked_periods_count bigint,
  cash_counts_count bigint,
  cash_count_differences_count bigint,
  same_person_approvals_count bigint
)
language plpgsql
stable
security definer
set search_path = public, app_private, pg_catalog
as $$
declare
  receipt_threshold bigint;
begin
  if p_organization_id is distinct from app_private.current_organization_id()
    or not (
      app_private.has_role(p_organization_id, array['admin']::public.app_role[])
      or app_private.is_finance_auditor(p_organization_id)
    ) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  select control.receipt_required_above_minor
  into receipt_threshold
  from app_private.finance_control(p_organization_id) control;

  return query
  select
    (select count(*)
     from public.transactions transaction_item
     where transaction_item.organization_id = p_organization_id
       and transaction_item.status = 'posted'
       and transaction_item.deleted_at is null
       and transaction_item.superseded_at is null
       and transaction_item.correction_role is distinct from 'reversal')::bigint,
    (select coalesce(sum(transaction_item.amount_minor), 0)::bigint
     from public.transactions transaction_item
     where transaction_item.organization_id = p_organization_id
       and transaction_item.status = 'posted'
       and transaction_item.deleted_at is null
       and transaction_item.superseded_at is null
       and transaction_item.correction_role is distinct from 'reversal'
       and transaction_item.type = 'income'),
    (select coalesce(sum(transaction_item.amount_minor), 0)::bigint
     from public.transactions transaction_item
     where transaction_item.organization_id = p_organization_id
       and transaction_item.status = 'posted'
       and transaction_item.deleted_at is null
       and transaction_item.superseded_at is null
       and transaction_item.correction_role is distinct from 'reversal'
       and transaction_item.type = 'expense'),
    (select count(*) from public.receipts receipt
     where receipt.organization_id = p_organization_id
       and receipt.archived_at is null and receipt.review_status = 'pending')::bigint,
    (select count(*) from public.receipts receipt
     where receipt.organization_id = p_organization_id
       and receipt.archived_at is null and receipt.review_status = 'approved')::bigint,
    (select count(*) from public.receipts receipt
     where receipt.organization_id = p_organization_id
       and receipt.archived_at is null and receipt.review_status = 'rejected')::bigint,
    (select count(*)
     from public.transactions transaction_item
     where transaction_item.organization_id = p_organization_id
       and transaction_item.status = 'posted'
       and transaction_item.deleted_at is null
       and transaction_item.superseded_at is null
       and transaction_item.correction_role is distinct from 'reversal'
       and transaction_item.type = 'expense'
       and receipt_threshold is not null
       and transaction_item.amount_minor >= receipt_threshold
       and not exists (
         select 1 from public.receipts receipt
         where receipt.organization_id = transaction_item.organization_id
           and receipt.transaction_id = transaction_item.id
           and receipt.archived_at is null
           and receipt.review_status = 'approved'
       ))::bigint,
    (select count(*) from public.accounting_periods period
     where period.organization_id = p_organization_id and period.status = 'open')::bigint,
    (select count(*) from public.accounting_periods period
     where period.organization_id = p_organization_id and period.status = 'locked')::bigint,
    (select count(*)
     from public.cash_counts cash_count
     join public.wallets wallet
       on wallet.id = cash_count.wallet_id
      and wallet.organization_id = cash_count.organization_id
      and wallet.type = 'cash'
     where cash_count.organization_id = p_organization_id)::bigint,
    (select count(*)
     from public.cash_counts cash_count
     join public.wallets wallet
       on wallet.id = cash_count.wallet_id
      and wallet.organization_id = cash_count.organization_id
      and wallet.type = 'cash'
     where cash_count.organization_id = p_organization_id
       and cash_count.difference_minor <> 0)::bigint,
    (select count(*) from public.receipts receipt
     where receipt.organization_id = p_organization_id
       and receipt.review_status = 'approved'
       and receipt.uploaded_by = receipt.reviewed_by)::bigint;
end;
$$;

create or replace function public.audit_cash_counts(p_organization_id text)
returns table (
  cash_count_id uuid,
  counted_at timestamptz,
  wallet_name text,
  book_amount_minor bigint,
  counted_amount_minor bigint,
  difference_minor bigint,
  counted_by_name text
)
language plpgsql
stable
security definer
set search_path = public, app_private, pg_catalog
as $$
begin
  if p_organization_id is distinct from app_private.current_organization_id()
    or not (
      app_private.has_role(p_organization_id, array['admin']::public.app_role[])
      or app_private.is_finance_auditor(p_organization_id)
    ) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  return query
  select
    cash_count.id,
    cash_count.created_at,
    wallet.name,
    cash_count.book_amount_minor,
    cash_count.counted_amount_minor,
    cash_count.difference_minor,
    coalesce(nullif(cash_count.counted_by_name, ''), nullif(counter.display_name, ''), 'Unbekannt')
  from public.cash_counts cash_count
  join public.wallets wallet
    on wallet.id = cash_count.wallet_id
   and wallet.organization_id = cash_count.organization_id
   and wallet.type = 'cash'
  left join public.profiles counter on counter.clerk_user_id = cash_count.counted_by
  where cash_count.organization_id = p_organization_id
  order by cash_count.created_at desc, cash_count.id desc;
end;
$$;

create or replace function public.audit_log(
  p_organization_id text,
  p_limit integer,
  p_before timestamptz
)
returns table (
  audit_log_id uuid,
  actor_name text,
  action text,
  table_name text,
  summary text,
  reason text,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public, app_private, pg_catalog
as $$
begin
  if p_organization_id is distinct from app_private.current_organization_id()
    or not (
      app_private.has_role(p_organization_id, array['admin']::public.app_role[])
      or app_private.is_finance_auditor(p_organization_id)
    ) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  return query
  select
    log.id,
    coalesce(nullif(actor.display_name, ''), 'Unbekannt'),
    log.action,
    log.table_name,
    case log.table_name
      when 'transactions' then 'Buchungsdaten geändert'
      when 'receipts' then 'Belegstatus geändert'
      when 'cash_counts' then 'Kassensturz dokumentiert'
      when 'accounting_periods' then 'Zeitraumstatus geändert'
      when 'finance_auditors' then 'Kassenprüfer-Zuordnung geändert'
      when 'finance_controls' then 'Finanzkontrollen geändert'
      when 'committee_memberships' then 'Mitgliedschaft geändert'
      else 'Datensatz geändert'
    end,
    case when nullif(btrim(log.reason), '') is null then null else 'Begründung erfasst' end,
    log.created_at
  from public.audit_logs log
  left join public.profiles actor on actor.clerk_user_id = log.actor_clerk_user_id
  where log.organization_id = p_organization_id
    and log.table_name in (
      'transactions',
      'receipts',
      'cash_counts',
      'accounting_periods',
      'finance_auditors',
      'finance_controls',
      'committee_memberships'
    )
    and (p_before is null or log.created_at < p_before)
  order by log.created_at desc, log.id desc
  limit least(greatest(coalesce(p_limit, 50), 1), 200);
end;
$$;

comment on function public.audit_log(text, integer, timestamptz) is
  'Kassenpruefer sees actor names and allowlisted finance event labels only. Raw old_values/new_values and free-text reasons are never returned; reasons are reduced to a presence marker. Only transactions, receipts, cash counts, periods, auditor assignments, finance controls, and class membership events are included; bank and other workspace events are omitted.';

revoke all on function public.set_finance_auditor(text, text, boolean) from public, anon;
revoke all on function public.audit_overview(text) from public, anon;
revoke all on function public.audit_transactions(text, date, date, integer, integer) from public, anon;
revoke all on function public.audit_receipts(text, text, integer, integer) from public, anon;
revoke all on function public.audit_cash_counts(text) from public, anon;
revoke all on function public.audit_log(text, integer, timestamptz) from public, anon;

grant execute on function public.set_finance_auditor(text, text, boolean) to authenticated;
grant execute on function public.audit_overview(text) to authenticated;
grant execute on function public.audit_transactions(text, date, date, integer, integer) to authenticated;
grant execute on function public.audit_receipts(text, text, integer, integer) to authenticated;
grant execute on function public.audit_cash_counts(text) to authenticated;
grant execute on function public.audit_log(text, integer, timestamptz) to authenticated;

commit;

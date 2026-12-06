-- Compact, exact finance read models for the dashboard, reports, and the paged ledger.
-- These functions run as the caller so the underlying RLS policies remain in force.

create or replace function public.get_finance_overview_snapshot(
  p_organization_id text,
  p_today date
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = public, app_private, pg_catalog
as $$
declare
  is_finance_member boolean;
  is_admin boolean;
  viewer_id text := app_private.current_clerk_user_id();
  control record;
  snapshot jsonb;
begin
  if p_organization_id is distinct from app_private.current_organization_id()
    or not app_private.is_member(p_organization_id) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  is_finance_member := app_private.has_role(p_organization_id, array['admin', 'supervisor']::public.app_role[]);
  if not is_finance_member then
    return (
      with public_rows as (
        select * from public.transparency_transactions
      ),
      amounts as (
        select
          coalesce(sum(amount_minor) filter (where public_type = 'income'), 0)::text as income_minor,
          coalesce(sum(amount_minor) filter (where public_type = 'expense'), 0)::text as expense_minor,
          count(*)::integer as transaction_count
        from public_rows
      ),
      category_totals as (
        select coalesce(category_name, 'Sonstiges') as name, sum(amount_minor) as amount_minor
        from public_rows
        where public_type = 'expense'
        group by coalesce(category_name, 'Sonstiges')
      ),
      categories as (
        select coalesce(
          jsonb_agg(jsonb_build_object(
            'name', category_totals.name,
            'amountMinor', category_totals.amount_minor::text,
            'progress', case when total.total_minor = 0 then 0 else round(category_totals.amount_minor * 100 / total.total_minor)::integer end
          ) order by category_totals.name),
          '[]'::jsonb
        ) as value
        from category_totals
        cross join (select coalesce(sum(amount_minor), 0) as total_minor from category_totals) total
      ),
      recent as (
        select coalesce(jsonb_agg(jsonb_build_object(
          'id', recent_rows.transaction_id,
          'title', recent_rows.public_title,
          'category', coalesce(recent_rows.category_name, 'Sonstiges'),
          'date', coalesce(recent_rows.public_date::text, ''),
          'amountMinor', case when recent_rows.public_type = 'expense' then (-recent_rows.amount_minor)::text else recent_rows.amount_minor::text end,
          'type', recent_rows.public_type::text,
          'receipt', false,
          'receiptId', null,
          'receiptFile', null,
          'receiptType', null,
          'reviewStatus', 'Geprüft',
          'createdByName', null,
          'createdAt', '',
          'account', coalesce(recent_rows.wallet_label, 'Nicht zugeordnet'),
          'walletId', null,
          'fromWalletId', null,
          'toWalletId', null,
          'createdBy', null,
          'canEdit', false,
          'canDelete', false
        ) order by recent_rows.public_date desc nulls last, recent_rows.transaction_id desc), '[]'::jsonb) as value
        from (
          select * from public_rows
          order by public_date desc nulls last, transaction_id desc
          limit 7
        ) recent_rows
      ),
      goals as (
        select coalesce(jsonb_agg(jsonb_build_object(
          'id', goal.id,
          'title', goal.title,
          'target_amount_minor', goal.target_amount_minor::text,
          'saved_amount_minor', goal.saved_amount_minor::text,
          'deadline', goal.deadline
        ) order by goal.deadline), '[]'::jsonb) as value
        from public.transparency_goal_progress goal
      )
      select jsonb_build_object(
        'role', 'student',
        'wallets', '[]'::jsonb,
        'transactions', recent.value,
        'transactionCount', amounts.transaction_count,
        'incomeMinor', amounts.income_minor,
        'expenseMinor', amounts.expense_minor,
        'missingReceiptCount', 0,
        'unreviewedTransactionCount', 0,
        'goals', goals.value,
        'categories', categories.value
      )
      from amounts, recent, goals, categories
    );
  end if;

  is_admin := app_private.has_role(p_organization_id, array['admin']::public.app_role[]);
  select * into control from app_private.finance_control(p_organization_id);

  with active_wallets as (
    select wallet.*
    from public.wallets wallet
    where wallet.organization_id = p_organization_id
      and wallet.type = 'cash'
      and wallet.status = 'active'
  ),
  effective_transactions as (
    select transaction_item.*
    from public.transactions transaction_item
    where transaction_item.organization_id = p_organization_id
      and transaction_item.status = 'posted'
      and transaction_item.deleted_at is null
      and transaction_item.superseded_at is null
      and (transaction_item.correction_role is null or transaction_item.correction_role <> 'reversal')
      and (
        transaction_item.from_wallet_id in (select id from active_wallets)
        or transaction_item.to_wallet_id in (select id from active_wallets)
      )
  ),
  wallet_balances as (
    select
      wallet.id,
      wallet.name,
      wallet.created_at,
      wallet.opening_balance_minor,
      wallet.card_number_visual,
      wallet.card_holder_visual,
      wallet.card_expiry_visual,
      wallet.card_color_visual,
      wallet.opening_balance_minor::numeric + coalesce(sum(case
        when transaction_item.type = 'income' and transaction_item.to_wallet_id = wallet.id then transaction_item.amount_minor
        when transaction_item.type = 'expense' and transaction_item.from_wallet_id = wallet.id then -transaction_item.amount_minor
        when transaction_item.type = 'transfer' and transaction_item.to_wallet_id = wallet.id then transaction_item.amount_minor
        when transaction_item.type = 'transfer' and transaction_item.from_wallet_id = wallet.id then -transaction_item.amount_minor
        else 0
      end), 0) as balance_minor,
      coalesce(sum(transaction_item.amount_minor) filter (where transaction_item.type = 'income' and transaction_item.to_wallet_id = wallet.id), 0) as income_minor,
      coalesce(sum(transaction_item.amount_minor) filter (where transaction_item.type = 'expense' and transaction_item.from_wallet_id = wallet.id), 0) as expense_minor
    from active_wallets wallet
    left join effective_transactions transaction_item
      on transaction_item.from_wallet_id = wallet.id or transaction_item.to_wallet_id = wallet.id
    group by wallet.id, wallet.name, wallet.created_at, wallet.opening_balance_minor,
      wallet.card_number_visual, wallet.card_holder_visual, wallet.card_expiry_visual, wallet.card_color_visual
  ),
  daily_changes as (
    select
      wallet.id as wallet_id,
      transaction_item.booked_at as movement_date,
      sum(case
        when transaction_item.type = 'income' and transaction_item.to_wallet_id = wallet.id then transaction_item.amount_minor
        when transaction_item.type = 'expense' and transaction_item.from_wallet_id = wallet.id then -transaction_item.amount_minor
        when transaction_item.type = 'transfer' and transaction_item.to_wallet_id = wallet.id then transaction_item.amount_minor
        when transaction_item.type = 'transfer' and transaction_item.from_wallet_id = wallet.id then -transaction_item.amount_minor
        else 0
      end) as amount_minor
    from active_wallets wallet
    join effective_transactions transaction_item
      on transaction_item.from_wallet_id = wallet.id or transaction_item.to_wallet_id = wallet.id
    where transaction_item.booked_at between p_today - 59 and p_today
    group by wallet.id, transaction_item.booked_at
  ),
  future_changes as (
    select
      wallet.id as wallet_id,
      coalesce(sum(case
        when transaction_item.type = 'income' and transaction_item.to_wallet_id = wallet.id then transaction_item.amount_minor
        when transaction_item.type = 'expense' and transaction_item.from_wallet_id = wallet.id then -transaction_item.amount_minor
        when transaction_item.type = 'transfer' and transaction_item.to_wallet_id = wallet.id then transaction_item.amount_minor
        when transaction_item.type = 'transfer' and transaction_item.from_wallet_id = wallet.id then -transaction_item.amount_minor
        else 0
      end), 0) as amount_minor
    from active_wallets wallet
    left join effective_transactions transaction_item
      on (transaction_item.from_wallet_id = wallet.id or transaction_item.to_wallet_id = wallet.id)
      and transaction_item.booked_at > p_today
    group by wallet.id
  ),
  history_days as (
    select wallet.id as wallet_id, day_value::date as movement_date
    from active_wallets wallet
    cross join generate_series(p_today - 59, p_today, interval '1 day') day_value
  ),
  history_rows as (
    select
      history_days.wallet_id,
      history_days.movement_date,
      coalesce(daily_changes.amount_minor, 0) as amount_minor,
      wallet_balances.balance_minor - future_changes.amount_minor
        - coalesce(sum(coalesce(daily_changes.amount_minor, 0)) over (
          partition by history_days.wallet_id
          order by history_days.movement_date desc
          rows between unbounded preceding and 1 preceding
        ), 0) as balance_minor
    from history_days
    join wallet_balances on wallet_balances.id = history_days.wallet_id
    join future_changes on future_changes.wallet_id = history_days.wallet_id
    left join daily_changes
      on daily_changes.wallet_id = history_days.wallet_id
      and daily_changes.movement_date = history_days.movement_date
  ),
  wallet_payload as (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', wallet_balances.id,
      'name', wallet_balances.name,
      'type', 'cash',
      'balanceMinor', wallet_balances.balance_minor::text,
      'openingBalanceMinor', wallet_balances.opening_balance_minor::text,
      'incomeMinor', wallet_balances.income_minor::text,
      'expenseMinor', wallet_balances.expense_minor::text,
      'cardNumberVisual', wallet_balances.card_number_visual,
      'cardHolderVisual', wallet_balances.card_holder_visual,
      'cardExpiryVisual', wallet_balances.card_expiry_visual,
      'cardColorVisual', wallet_balances.card_color_visual,
      'lastCountAt', latest_count.created_at,
      'lastCountedAmountMinor', latest_count.counted_amount_minor::text,
      'lastCountDifferenceMinor', latest_count.difference_minor::text,
      'lastCountedByName', latest_count.counted_by_name,
      'connected', jsonb_build_object('display_name', null, 'iban_last4', null, 'bic', null, 'account_holder', null),
      'historyMovements', coalesce((
        select jsonb_agg(jsonb_build_object(
          'date', history_rows.movement_date::text,
          'type', case when history_rows.amount_minor < 0 then 'expense' else 'income' end,
          'amountMinor', abs(history_rows.amount_minor)::text,
          'fromWalletId', case when history_rows.amount_minor < 0 then wallet_balances.id else null end,
          'toWalletId', case when history_rows.amount_minor >= 0 then wallet_balances.id else null end
        ) order by history_rows.movement_date)
        from history_rows
        where history_rows.wallet_id = wallet_balances.id
          and history_rows.amount_minor <> 0
      ), '[]'::jsonb) || case when future_changes.amount_minor <> 0 then jsonb_build_array(jsonb_build_object(
        'date', '9999-12-31',
        'type', case when future_changes.amount_minor < 0 then 'expense' else 'income' end,
        'amountMinor', abs(future_changes.amount_minor)::text,
        'fromWalletId', case when future_changes.amount_minor < 0 then wallet_balances.id else null end,
        'toWalletId', case when future_changes.amount_minor >= 0 then wallet_balances.id else null end
      )) else '[]'::jsonb end
    ) order by wallet_balances.created_at, wallet_balances.id), '[]'::jsonb) as value
    from wallet_balances
    join future_changes on future_changes.wallet_id = wallet_balances.id
    left join lateral (
      select count_item.counted_amount_minor, count_item.difference_minor, count_item.counted_by_name, count_item.created_at
      from public.cash_counts count_item
      where count_item.organization_id = p_organization_id and count_item.wallet_id = wallet_balances.id
      order by count_item.created_at desc, count_item.id desc
      limit 1
    ) latest_count on true
  ),
  transaction_totals as (
    select
      count(*)::integer as transaction_count,
      coalesce(sum(transaction_item.amount_minor) filter (where transaction_item.type = 'income'), 0)::text as income_minor,
      coalesce(sum(transaction_item.amount_minor) filter (where transaction_item.type = 'expense'), 0)::text as expense_minor,
      count(*) filter (where not exists (
        select 1 from public.receipts approved_receipt
        where approved_receipt.organization_id = p_organization_id
          and approved_receipt.transaction_id = transaction_item.id
          and approved_receipt.archived_at is null
          and approved_receipt.review_status = 'approved'
      ))::integer as unreviewed_transaction_count,
      count(*) filter (where transaction_item.type = 'expense'
        and control.receipt_required_above_minor is not null
        and transaction_item.amount_minor > control.receipt_required_above_minor
        and not exists (
          select 1 from public.receipts approved_receipt
          where approved_receipt.organization_id = p_organization_id
            and approved_receipt.transaction_id = transaction_item.id
            and approved_receipt.archived_at is null
            and approved_receipt.review_status = 'approved'
        ))::integer as missing_receipt_count
    from effective_transactions transaction_item
  ),
  category_totals as (
    select coalesce(category.name, 'Sonstiges') as name, sum(transaction_item.amount_minor) as amount_minor
    from effective_transactions transaction_item
    left join public.categories category on category.id = transaction_item.category_id
    where transaction_item.type = 'expense'
    group by coalesce(category.name, 'Sonstiges')
  ),
  categories as (
    select coalesce(jsonb_agg(jsonb_build_object(
      'name', category_totals.name,
      'amountMinor', category_totals.amount_minor::text,
      'progress', case when total.total_minor = 0 then 0 else round(category_totals.amount_minor * 100 / total.total_minor)::integer end
    ) order by category_totals.name), '[]'::jsonb) as value
    from category_totals
    cross join (select coalesce(sum(amount_minor), 0) as total_minor from category_totals) total
  ),
  recent as (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', recent_rows.id,
      'title', recent_rows.title,
      'category', coalesce(recent_rows.category_name, 'Sonstiges'),
      'date', coalesce(recent_rows.booked_at::text, ''),
      'amountMinor', case when recent_rows.type = 'expense' then (-recent_rows.amount_minor)::text else recent_rows.amount_minor::text end,
      'type', recent_rows.type::text,
      'receipt', recent_rows.receipt_id is not null,
      'receiptId', recent_rows.receipt_id,
      'receiptFile', recent_rows.receipt_file,
      'receiptType', recent_rows.receipt_type,
      'reviewStatus', case when recent_rows.receipt_status = 'approved' then 'Geprüft' when recent_rows.receipt_status = 'rejected' then 'Ungültig' else 'Zu prüfen' end,
      'createdByName', recent_rows.created_by_name,
      'createdAt', recent_rows.created_at,
      'account', coalesce(recent_rows.wallet_name, 'Nicht zugeordnet'),
      'walletId', recent_rows.wallet_id,
      'fromWalletId', recent_rows.from_wallet_id,
      'toWalletId', recent_rows.to_wallet_id,
      'createdBy', recent_rows.created_by,
      'canEdit', is_admin or recent_rows.created_by = viewer_id,
      'canDelete', is_admin,
      'receiptMissing', recent_rows.receipt_missing,
      'daysOpen', case when recent_rows.receipt_missing then greatest(0, p_today - coalesce(recent_rows.booked_at, recent_rows.created_at::date)) else null end,
      'receiptReminderDays', control.receipt_reminder_days,
      'fromBank', coalesce(recent_rows.idempotency_key like 'bank:%', false),
      'canAttach', true
    ) order by recent_rows.booked_at desc nulls last, recent_rows.created_at desc, recent_rows.id desc), '[]'::jsonb) as value
    from (
      select
        transaction_item.id,
        transaction_item.title,
        transaction_item.type,
        transaction_item.booked_at,
        transaction_item.amount_minor,
        transaction_item.from_wallet_id,
        transaction_item.to_wallet_id,
        transaction_item.created_by,
        transaction_item.created_at::text as created_at,
        transaction_item.idempotency_key,
        category.name as category_name,
        case when transaction_item.type = 'income' then to_wallet.name else from_wallet.name end as wallet_name,
        case when transaction_item.type = 'income' then transaction_item.to_wallet_id else transaction_item.from_wallet_id end as wallet_id,
        coalesce(creator.display_name, creator.email, 'Unbekannt') as created_by_name,
        receipt.id as receipt_id,
        receipt.file_name as receipt_file,
        receipt.mime_type as receipt_type,
        receipt.review_status as receipt_status,
        transaction_item.type = 'expense'
          and control.receipt_required_above_minor is not null
          and transaction_item.amount_minor > control.receipt_required_above_minor
          and not exists (
            select 1 from public.receipts approved_receipt
            where approved_receipt.organization_id = p_organization_id
              and approved_receipt.transaction_id = transaction_item.id
              and approved_receipt.archived_at is null
              and approved_receipt.review_status = 'approved'
          ) as receipt_missing
      from effective_transactions transaction_item
      left join public.categories category on category.id = transaction_item.category_id
      left join active_wallets from_wallet on from_wallet.id = transaction_item.from_wallet_id
      left join active_wallets to_wallet on to_wallet.id = transaction_item.to_wallet_id
      left join public.profiles creator on creator.clerk_user_id = transaction_item.created_by
      left join lateral (
        select receipt_item.id, receipt_item.file_name, receipt_item.mime_type, receipt_item.review_status
        from public.receipts receipt_item
        where receipt_item.organization_id = p_organization_id
          and receipt_item.transaction_id = transaction_item.id
          and receipt_item.archived_at is null
        order by (receipt_item.review_status = 'approved') desc, receipt_item.created_at desc, receipt_item.id desc
        limit 1
      ) receipt on true
      order by transaction_item.booked_at desc nulls last, transaction_item.created_at desc, transaction_item.id desc
      limit 7
    ) recent_rows
  ),
  goal_totals as (
    select
      goal.id,
      goal.title,
      goal.target_amount_minor,
      goal.deadline,
      coalesce(sum(contribution.allocated_amount_minor) filter (where contribution_transaction.id is not null), 0)::text as saved_amount_minor
    from public.fundraising_goals goal
    left join public.goal_contributions contribution on contribution.goal_id = goal.id
    left join public.transactions contribution_transaction
      on contribution_transaction.id = contribution.transaction_id
      and contribution_transaction.status = 'posted'
      and contribution_transaction.deleted_at is null
      and contribution_transaction.superseded_at is null
    where goal.organization_id = p_organization_id and goal.status <> 'archived'
    group by goal.id
  ),
  goals as (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', goal_totals.id,
      'title', goal_totals.title,
      'target_amount_minor', goal_totals.target_amount_minor::text,
      'saved_amount_minor', goal_totals.saved_amount_minor,
      'deadline', goal_totals.deadline
    ) order by goal_totals.deadline), '[]'::jsonb) as value
    from goal_totals
  )
  select jsonb_build_object(
    'role', 'committee',
    'wallets', wallet_payload.value,
    'transactions', recent.value,
    'transactionCount', transaction_totals.transaction_count,
    'incomeMinor', transaction_totals.income_minor,
    'expenseMinor', transaction_totals.expense_minor,
    'missingReceiptCount', transaction_totals.missing_receipt_count,
    'unreviewedTransactionCount', transaction_totals.unreviewed_transaction_count,
    'goals', goals.value,
    'categories', categories.value
  )
  into snapshot
  from wallet_payload, transaction_totals, recent, categories, goals;

  return snapshot;
end;
$$;

create or replace function public.get_finance_report_snapshot(
  p_organization_id text,
  p_first_month date
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = public, app_private, pg_catalog
as $$
declare
  is_finance_member boolean;
  snapshot jsonb;
begin
  if p_organization_id is distinct from app_private.current_organization_id()
    or not app_private.is_member(p_organization_id) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if p_first_month is null or extract(day from p_first_month) <> 1 then
    raise exception 'INVALID_PERIOD' using errcode = '22023';
  end if;

  is_finance_member := app_private.has_role(p_organization_id, array['admin', 'supervisor']::public.app_role[]);
  if not is_finance_member then
    with public_rows as (
      select * from public.transparency_transactions
    ),
    totals as (
      select
        coalesce(sum(amount_minor) filter (where public_type = 'income'), 0)::text as income_minor,
        coalesce(sum(amount_minor) filter (where public_type = 'expense'), 0)::text as expense_minor,
        count(*)::integer as transaction_count
      from public_rows
    ),
    months as (
      select month_start::date as month_start
      from generate_series(p_first_month, (p_first_month + interval '5 months')::date, interval '1 month') month_start
    ),
    cashflow as (
      select coalesce(jsonb_agg(jsonb_build_object(
        'monthKey', months.month_start::text,
        'incomeMinor', coalesce(month_totals.income_minor, 0)::text,
        'expenseMinor', coalesce(month_totals.expense_minor, 0)::text
      ) order by months.month_start), '[]'::jsonb) as value
      from months
      left join lateral (
        select
          sum(public_rows.amount_minor) filter (where public_rows.public_type = 'income') as income_minor,
          sum(public_rows.amount_minor) filter (where public_rows.public_type = 'expense') as expense_minor
        from public_rows
        where public_rows.public_date >= months.month_start
          and public_rows.public_date < (months.month_start + interval '1 month')::date
      ) month_totals on true
    ),
    category_totals as (
      select coalesce(category_name, 'Sonstiges') as name, sum(amount_minor) as amount_minor
      from public_rows
      where public_type = 'expense'
      group by coalesce(category_name, 'Sonstiges')
    ),
    categories as (
      select coalesce(jsonb_agg(jsonb_build_object('name', name, 'amountMinor', amount_minor::text) order by name), '[]'::jsonb) as value
      from category_totals
    ),
    goals as (
      select coalesce(jsonb_agg(jsonb_build_object(
        'name', goal.title,
        'savedMinor', goal.saved_amount_minor::text,
        'targetMinor', goal.target_amount_minor::text
      ) order by goal.deadline), '[]'::jsonb) as value
      from public.transparency_goal_progress goal
    )
    select jsonb_build_object(
      'publicOnly', true,
      'incomeMinor', totals.income_minor,
      'expenseMinor', totals.expense_minor,
      'netMinor', (totals.income_minor::numeric - totals.expense_minor::numeric)::text,
      'liquidMinor', '0',
      'walletCount', 0,
      'reviewCount', 0,
      'reviewedReceiptCount', 0,
      'unassignedReceiptCount', 0,
      'reconciliationPercent', null,
      'transactionCount', totals.transaction_count,
      'openingMinor', '0',
      'cashflowMinor', cashflow.value,
      'categoriesMinor', categories.value,
      'goalsMinor', goals.value
    ) into snapshot
    from totals, cashflow, categories, goals;
    return snapshot;
  end if;

  with active_wallets as (
    select wallet.id, wallet.opening_balance_minor
    from public.wallets wallet
    where wallet.organization_id = p_organization_id and wallet.type = 'cash' and wallet.status = 'active'
  ),
  effective_transactions as (
    select transaction_item.*
    from public.transactions transaction_item
    where transaction_item.organization_id = p_organization_id
      and transaction_item.status = 'posted'
      and transaction_item.deleted_at is null
      and transaction_item.superseded_at is null
      and (transaction_item.correction_role is null or transaction_item.correction_role <> 'reversal')
      and (
        transaction_item.from_wallet_id in (select id from active_wallets)
        or transaction_item.to_wallet_id in (select id from active_wallets)
      )
  ),
  totals as (
    select
      coalesce(sum(amount_minor) filter (where type = 'income'), 0)::text as income_minor,
      coalesce(sum(amount_minor) filter (where type = 'expense'), 0)::text as expense_minor,
      count(*)::integer as transaction_count
    from effective_transactions
  ),
  months as (
    select month_start::date as month_start
    from generate_series(p_first_month, (p_first_month + interval '5 months')::date, interval '1 month') month_start
  ),
  cashflow as (
    select coalesce(jsonb_agg(jsonb_build_object(
      'monthKey', months.month_start::text,
      'incomeMinor', coalesce(month_totals.income_minor, 0)::text,
      'expenseMinor', coalesce(month_totals.expense_minor, 0)::text
    ) order by months.month_start), '[]'::jsonb) as value
    from months
    left join lateral (
      select
        sum(effective_transactions.amount_minor) filter (where effective_transactions.type = 'income') as income_minor,
        sum(effective_transactions.amount_minor) filter (where effective_transactions.type = 'expense') as expense_minor
      from effective_transactions
      where effective_transactions.booked_at >= months.month_start
        and effective_transactions.booked_at < (months.month_start + interval '1 month')::date
    ) month_totals on true
  ),
  category_totals as (
    select coalesce(category.name, 'Sonstiges') as name, sum(transaction_item.amount_minor) as amount_minor
    from effective_transactions transaction_item
    left join public.categories category on category.id = transaction_item.category_id
    where transaction_item.type = 'expense'
    group by coalesce(category.name, 'Sonstiges')
  ),
  categories as (
    select coalesce(jsonb_agg(jsonb_build_object('name', name, 'amountMinor', amount_minor::text) order by name), '[]'::jsonb) as value
    from category_totals
  ),
  opening as (
    select
      coalesce((select sum(wallet.opening_balance_minor) from active_wallets wallet), 0)::numeric
      + coalesce((select sum(case when transaction_item.type = 'income' then transaction_item.amount_minor when transaction_item.type = 'expense' then -transaction_item.amount_minor else 0 end)
        from effective_transactions transaction_item
        where transaction_item.booked_at is null or transaction_item.booked_at < p_first_month), 0) as amount_minor
  ),
  wallet_totals as (
    select count(*)::integer as wallet_count,
      coalesce((select sum(wallet.opening_balance_minor) from active_wallets wallet), 0)::numeric
        + coalesce((select sum(case
          when transaction_item.type = 'income' then transaction_item.amount_minor
          when transaction_item.type = 'expense' then -transaction_item.amount_minor
          else 0
        end) from effective_transactions transaction_item), 0) as liquid_minor
    from active_wallets wallet
  ),
  receipt_totals as (
    select
      count(*) filter (where receipt.review_status = 'pending')::integer as review_count,
      count(*) filter (where receipt.review_status = 'approved')::integer as reviewed_receipt_count,
      count(*) filter (where receipt.transaction_id is null)::integer as unassigned_receipt_count
    from public.receipts receipt
    where receipt.organization_id = p_organization_id and receipt.archived_at is null
  ),
  latest_counts as (
    select distinct on (count_item.wallet_id) count_item.wallet_id, count_item.difference_minor
    from public.cash_counts count_item
    join active_wallets wallet on wallet.id = count_item.wallet_id
    where count_item.organization_id = p_organization_id
    order by count_item.wallet_id, count_item.created_at desc, count_item.id desc
  ),
  reconciliation as (
    select case
      when wallet_totals.wallet_count = 0 or count(latest_counts.wallet_id) <> wallet_totals.wallet_count then null
      else round(count(*) filter (where latest_counts.difference_minor = 0)::numeric * 100 / wallet_totals.wallet_count)::integer
    end as value
    from wallet_totals
    left join latest_counts on true
    group by wallet_totals.wallet_count
  ),
  goals as (
    select coalesce(jsonb_agg(jsonb_build_object(
      'name', goal.title,
      'savedMinor', coalesce(contributions.saved_minor, 0)::text,
      'targetMinor', goal.target_amount_minor::text
    ) order by goal.deadline), '[]'::jsonb) as value
    from public.fundraising_goals goal
    left join lateral (
      select sum(contribution.allocated_amount_minor) as saved_minor
      from public.goal_contributions contribution
      join public.transactions contribution_transaction on contribution_transaction.id = contribution.transaction_id
      where contribution.goal_id = goal.id
        and contribution_transaction.status = 'posted'
        and contribution_transaction.deleted_at is null
        and contribution_transaction.superseded_at is null
        and contribution_transaction.organization_id = p_organization_id
    ) contributions on true
    where goal.organization_id = p_organization_id and goal.status <> 'archived'
  )
  select jsonb_build_object(
    'publicOnly', false,
    'incomeMinor', totals.income_minor,
    'expenseMinor', totals.expense_minor,
    'netMinor', (totals.income_minor::numeric - totals.expense_minor::numeric)::text,
    'liquidMinor', wallet_totals.liquid_minor::text,
    'walletCount', wallet_totals.wallet_count,
    'reviewCount', receipt_totals.review_count,
    'reviewedReceiptCount', receipt_totals.reviewed_receipt_count,
    'unassignedReceiptCount', receipt_totals.unassigned_receipt_count,
    'reconciliationPercent', reconciliation.value,
    'transactionCount', totals.transaction_count,
    'openingMinor', opening.amount_minor::text,
    'cashflowMinor', cashflow.value,
    'categoriesMinor', categories.value,
    'goalsMinor', goals.value
  ) into snapshot
  from totals, cashflow, categories, opening, wallet_totals, receipt_totals, reconciliation, goals;

  return snapshot;
end;
$$;

create or replace function public.get_finance_transaction_page(
  p_organization_id text,
  p_page integer,
  p_page_size integer,
  p_query text default null,
  p_category text default null,
  p_direction text default 'all',
  p_start_date date default null,
  p_end_date date default null,
  p_min_amount_minor bigint default null,
  p_max_amount_minor bigint default null,
  p_receipt_filter text default 'Alle',
  p_missing_receipt_only boolean default false,
  p_review_filter text default 'Alle'
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = public, app_private, pg_catalog
as $$
declare
  is_finance_member boolean;
  is_admin boolean;
  viewer_id text := app_private.current_clerk_user_id();
  control record;
  has_second_reviewer boolean := false;
  offset_rows integer;
  page_result jsonb;
begin
  if p_organization_id is distinct from app_private.current_organization_id()
    or not app_private.is_member(p_organization_id) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if p_page is null or p_page < 1 or p_page > 100000
    or p_page_size is null or p_page_size < 1 or p_page_size > 100 then
    raise exception 'INVALID_PAGINATION' using errcode = '22023';
  end if;
  if p_direction not in ('all', 'income', 'expense')
    or p_receipt_filter not in ('Alle', 'Vorhanden', 'Fehlt')
    or p_review_filter not in ('Alle', 'Geprüft', 'Zu prüfen', 'Ungültig') then
    raise exception 'INVALID_FILTER' using errcode = '22023';
  end if;

  offset_rows := (p_page - 1) * p_page_size;
  is_finance_member := app_private.has_role(p_organization_id, array['admin', 'supervisor']::public.app_role[]);

  if not is_finance_member then
    with public_rows as (
      select
        transaction_id,
        public_title,
        coalesce(category_name, 'Sonstiges') as category_name,
        public_date,
        amount_minor,
        public_type,
        coalesce(wallet_label, 'Nicht zugeordnet') as wallet_label
      from public.transparency_transactions
    ),
    matching as (
      select public_rows.*
      from public_rows
      where (p_direction = 'all' or (p_direction = 'income' and public_type <> 'expense') or (p_direction = 'expense' and public_type = 'expense'))
        and (p_category is null or category_name = p_category)
        and (p_start_date is null or public_date >= p_start_date)
        and (p_end_date is null or public_date <= p_end_date)
        and (p_min_amount_minor is null or amount_minor >= p_min_amount_minor)
        and (p_max_amount_minor is null or amount_minor <= p_max_amount_minor)
        and (coalesce(btrim(p_query), '') = '' or position(lower(btrim(p_query)) in lower(concat_ws(' ', public_title, category_name, to_char(public_date, 'DD.MM.YYYY')))) > 0)
        and p_receipt_filter = 'Alle'
        and not p_missing_receipt_only
        and p_review_filter in ('Alle', 'Geprüft')
    ),
    amounts as (
      select
        coalesce(sum(amount_minor) filter (where public_type = 'income'), 0)::text as income_minor,
        coalesce(sum(amount_minor) filter (where public_type = 'expense'), 0)::text as expense_minor,
        count(*)::integer as transaction_count
      from public_rows
    ),
    visible as (
      select * from matching
      order by public_date desc nulls last, transaction_id desc
      offset offset_rows limit p_page_size
    ),
    rows as (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', visible.transaction_id,
        'title', visible.public_title,
        'category', visible.category_name,
        'date', coalesce(visible.public_date::text, ''),
        'amountMinor', case when visible.public_type = 'expense' then (-visible.amount_minor)::text else visible.amount_minor::text end,
        'type', visible.public_type::text,
        'receipt', false,
        'receiptId', null,
        'receiptFile', null,
        'receiptType', null,
        'reviewStatus', 'Geprüft',
        'createdByName', null,
        'createdAt', '',
        'account', visible.wallet_label,
        'walletId', null,
        'fromWalletId', null,
        'toWalletId', null,
        'createdBy', null,
        'canEdit', false,
        'canDelete', false,
        'receiptMissing', false,
        'fromBank', false,
        'canAttach', false
      ) order by visible.public_date desc nulls last, visible.transaction_id desc), '[]'::jsonb) as value
      from visible
    )
    select jsonb_build_object(
      'items', rows.value,
      'totalCount', (select count(*)::integer from matching),
      'summary', jsonb_build_object(
        'incomeMinor', amounts.income_minor,
        'expenseMinor', amounts.expense_minor,
        'netMinor', (amounts.income_minor::numeric - amounts.expense_minor::numeric)::text,
        'transactionCount', amounts.transaction_count,
        'missingReceiptCount', 0
      ),
      'wallets', '[]'::jsonb
    ) into page_result
    from rows, amounts;
    return page_result;
  end if;

  is_admin := app_private.has_role(p_organization_id, array['admin']::public.app_role[]);
  select * into control from app_private.finance_control(p_organization_id);
  has_second_reviewer := control.four_eyes and app_private.has_second_reviewer(p_organization_id, viewer_id);

  with active_wallets as (
    select wallet.id, wallet.name, wallet.created_at, wallet.opening_balance_minor
    from public.wallets wallet
    where wallet.organization_id = p_organization_id and wallet.type = 'cash' and wallet.status = 'active'
  ),
  effective_transactions as (
    select transaction_item.*
    from public.transactions transaction_item
    where transaction_item.organization_id = p_organization_id
      and transaction_item.status = 'posted'
      and transaction_item.deleted_at is null
      and transaction_item.superseded_at is null
      and (transaction_item.correction_role is null or transaction_item.correction_role <> 'reversal')
      and (
        transaction_item.from_wallet_id in (select id from active_wallets)
        or transaction_item.to_wallet_id in (select id from active_wallets)
      )
  ),
  transaction_rows as (
    select
      transaction_item.*,
      coalesce(category.name, 'Sonstiges') as category_name,
      case when transaction_item.type = 'income' then to_wallet.name else from_wallet.name end as wallet_name,
      case when transaction_item.type = 'income' then transaction_item.to_wallet_id else transaction_item.from_wallet_id end as wallet_id,
      coalesce(creator.display_name, creator.email) as created_by_name,
      receipt.id as receipt_id,
      receipt.file_name as receipt_file,
      receipt.mime_type as receipt_type,
      receipt.uploaded_by as receipt_uploaded_by,
      receipt.reviewed_by as receipt_reviewed_by,
      receipt.reviewed_at as receipt_reviewed_at,
      receipt.review_status as receipt_review_status,
      receipt.id is not null as has_receipt,
      exists (
        select 1 from public.receipts approved_receipt
        where approved_receipt.organization_id = p_organization_id
          and approved_receipt.transaction_id = transaction_item.id
          and approved_receipt.archived_at is null
          and approved_receipt.review_status = 'approved'
      ) as has_approved_receipt,
      transaction_item.type = 'expense'
        and control.receipt_required_above_minor is not null
        and transaction_item.amount_minor > control.receipt_required_above_minor
        and not exists (
          select 1 from public.receipts approved_receipt
          where approved_receipt.organization_id = p_organization_id
            and approved_receipt.transaction_id = transaction_item.id
            and approved_receipt.archived_at is null
            and approved_receipt.review_status = 'approved'
        ) as receipt_missing
    from effective_transactions transaction_item
    left join public.categories category on category.id = transaction_item.category_id
    left join active_wallets from_wallet on from_wallet.id = transaction_item.from_wallet_id
    left join active_wallets to_wallet on to_wallet.id = transaction_item.to_wallet_id
    left join public.profiles creator on creator.clerk_user_id = transaction_item.created_by
    left join lateral (
      select receipt_item.id, receipt_item.file_name, receipt_item.mime_type, receipt_item.uploaded_by, receipt_item.reviewed_by, receipt_item.reviewed_at, receipt_item.review_status
      from public.receipts receipt_item
      where receipt_item.organization_id = p_organization_id
        and receipt_item.transaction_id = transaction_item.id
        and receipt_item.archived_at is null
      order by (receipt_item.review_status = 'approved') desc, receipt_item.created_at desc, receipt_item.id desc
      limit 1
    ) receipt on true
  ),
  summary as (
    select
      coalesce(sum(transaction_item.amount_minor) filter (where transaction_item.type = 'income'), 0)::text as income_minor,
      coalesce(sum(transaction_item.amount_minor) filter (where transaction_item.type = 'expense'), 0)::text as expense_minor,
      count(*)::integer as transaction_count,
      count(*) filter (where transaction_item.type = 'expense'
        and control.receipt_required_above_minor is not null
        and transaction_item.amount_minor > control.receipt_required_above_minor
        and not exists (
          select 1 from public.receipts approved_receipt
          where approved_receipt.organization_id = p_organization_id
            and approved_receipt.transaction_id = transaction_item.id
            and approved_receipt.archived_at is null
            and approved_receipt.review_status = 'approved'
        ))::integer as missing_receipt_count
    from effective_transactions transaction_item
  ),
  matching as (
    select transaction_rows.*
    from transaction_rows
    where (p_direction = 'all' or (p_direction = 'income' and transaction_rows.type <> 'expense') or (p_direction = 'expense' and transaction_rows.type = 'expense'))
      and (p_category is null or transaction_rows.category_name = p_category)
      and (p_start_date is null or transaction_rows.booked_at >= p_start_date)
      and (p_end_date is null or transaction_rows.booked_at <= p_end_date)
      and (p_min_amount_minor is null or transaction_rows.amount_minor >= p_min_amount_minor)
      and (p_max_amount_minor is null or transaction_rows.amount_minor <= p_max_amount_minor)
      and (coalesce(btrim(p_query), '') = '' or position(lower(btrim(p_query)) in lower(concat_ws(' ', transaction_rows.title, transaction_rows.category_name, to_char(transaction_rows.booked_at, 'DD.MM.YYYY')))) > 0)
      and (p_receipt_filter = 'Alle' or (p_receipt_filter = 'Vorhanden' and transaction_rows.has_receipt) or (p_receipt_filter = 'Fehlt' and not transaction_rows.has_receipt))
      and (not p_missing_receipt_only or transaction_rows.receipt_missing)
      and (p_review_filter = 'Alle'
        or (p_review_filter = 'Geprüft' and transaction_rows.receipt_review_status = 'approved')
        or (p_review_filter = 'Ungültig' and transaction_rows.receipt_review_status = 'rejected')
        or (p_review_filter = 'Zu prüfen' and transaction_rows.receipt_review_status is distinct from 'approved' and transaction_rows.receipt_review_status is distinct from 'rejected'))
  ),
  page_rows as (
    select * from matching
    order by booked_at desc nulls last, created_at desc, id desc
    offset offset_rows limit p_page_size
  ),
  item_payload as (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', page_rows.id,
      'title', page_rows.title,
      'category', page_rows.category_name,
      'date', coalesce(page_rows.booked_at::text, ''),
      'amountMinor', case when page_rows.type = 'expense' then (-page_rows.amount_minor)::text else page_rows.amount_minor::text end,
      'type', page_rows.type::text,
      'receipt', page_rows.has_receipt,
      'receiptId', page_rows.receipt_id,
      'receiptFile', page_rows.receipt_file,
      'receiptType', page_rows.receipt_type,
      'reviewStatus', case when page_rows.receipt_review_status = 'approved' then 'Geprüft' when page_rows.receipt_review_status = 'rejected' then 'Ungültig' else 'Zu prüfen' end,
      'uploadedById', page_rows.receipt_uploaded_by,
      'uploadedByMe', page_rows.receipt_uploaded_by = viewer_id,
      'reviewedByName', case when page_rows.receipt_review_status = 'approved' then coalesce(reviewed_by.display_name, reviewed_by.email, 'Unbekannt') else null end,
      'reviewedAt', case when page_rows.receipt_review_status = 'approved' then page_rows.receipt_reviewed_at else null end,
      'receiptMissing', page_rows.receipt_missing,
      'daysOpen', case when page_rows.receipt_missing then greatest(0, (now() at time zone 'Europe/Berlin')::date - coalesce(page_rows.booked_at, page_rows.created_at::date)) else null end,
      'receiptReminderDays', control.receipt_reminder_days,
      'createdByName', page_rows.created_by_name,
      'createdAt', page_rows.created_at,
      'account', coalesce(page_rows.wallet_name, 'Nicht zugeordnet'),
      'walletId', page_rows.wallet_id,
      'createdBy', page_rows.created_by,
      'canEdit', is_admin or page_rows.created_by = viewer_id,
      'canDelete', is_admin,
      'fromBank', coalesce(page_rows.idempotency_key like 'bank:%', false),
      'canAttach', true,
      'needsOtherReviewer', page_rows.receipt_id is not null and has_second_reviewer and control.four_eyes
        and (page_rows.receipt_uploaded_by = viewer_id or page_rows.created_by = viewer_id)
    ) order by page_rows.booked_at desc nulls last, page_rows.created_at desc, page_rows.id desc), '[]'::jsonb) as value
    from page_rows
    left join public.profiles reviewed_by on reviewed_by.clerk_user_id = page_rows.receipt_reviewed_by
  ),
  wallet_payload as (
    select coalesce(jsonb_agg(jsonb_build_object('id', wallet.id, 'name', wallet.name) order by wallet.created_at, wallet.id), '[]'::jsonb) as value
    from active_wallets wallet
  )
  select jsonb_build_object(
    'items', item_payload.value,
    'totalCount', (select count(*)::integer from matching),
    'summary', jsonb_build_object(
      'incomeMinor', summary.income_minor,
      'expenseMinor', summary.expense_minor,
      'netMinor', (summary.income_minor::numeric - summary.expense_minor::numeric)::text,
      'transactionCount', summary.transaction_count,
      'missingReceiptCount', summary.missing_receipt_count
    ),
    'wallets', wallet_payload.value
  ) into page_result
  from item_payload, summary, wallet_payload;

  return page_result;
end;
$$;

create or replace function public.get_finance_duplicate_bookings(
  p_organization_id text,
  p_suggestions jsonb
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = public, app_private, pg_catalog
as $$
declare
  duplicate_result jsonb;
begin
  if p_organization_id is distinct from app_private.current_organization_id()
    or not app_private.has_role(p_organization_id, array['admin', 'supervisor']::public.app_role[]) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if p_suggestions is null or jsonb_typeof(p_suggestions) <> 'array' or jsonb_array_length(p_suggestions) > 200 then
    raise exception 'INVALID_SUGGESTIONS' using errcode = '22023';
  end if;

  with suggestions as (
    select
      suggestion.value ->> 'id' as suggestion_id,
      (suggestion.value ->> 'amountMinor')::numeric as signed_amount_minor,
      (suggestion.value ->> 'bookedAt')::date as booked_at,
      suggestion.ordinality
    from jsonb_array_elements(p_suggestions) with ordinality as suggestion(value, ordinality)
  ),
  active_wallets as (
    select wallet.id
    from public.wallets wallet
    where wallet.organization_id = p_organization_id and wallet.type = 'cash' and wallet.status = 'active'
  ),
  effective_transactions as (
    select transaction_item.*
    from public.transactions transaction_item
    where transaction_item.organization_id = p_organization_id
      and transaction_item.status = 'posted'
      and transaction_item.deleted_at is null
      and transaction_item.superseded_at is null
      and (transaction_item.correction_role is null or transaction_item.correction_role <> 'reversal')
      and (
        transaction_item.from_wallet_id in (select id from active_wallets)
        or transaction_item.to_wallet_id in (select id from active_wallets)
      )
  ),
  ranked_matches as (
    select
      suggestions.suggestion_id,
      suggestions.ordinality as suggestion_order,
      transaction_item.id,
      transaction_item.title,
      case when transaction_item.type = 'expense' then -transaction_item.amount_minor else transaction_item.amount_minor end as signed_amount_minor,
      transaction_item.booked_at,
      row_number() over (
        partition by suggestions.ordinality
        order by abs(transaction_item.booked_at - suggestions.booked_at), transaction_item.booked_at desc, transaction_item.created_at desc, transaction_item.id desc
      ) as match_order
    from suggestions
    join effective_transactions transaction_item
      on transaction_item.booked_at between suggestions.booked_at - 3 and suggestions.booked_at + 3
      and (case when transaction_item.type = 'expense' then -transaction_item.amount_minor else transaction_item.amount_minor end) = suggestions.signed_amount_minor
    where transaction_item.idempotency_key is null or transaction_item.idempotency_key not like 'bank:%'
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'suggestionId', ranked_matches.suggestion_id,
    'booking', jsonb_build_object(
      'id', ranked_matches.id,
      'title', ranked_matches.title,
      'amountMinor', ranked_matches.signed_amount_minor::text,
      'date', ranked_matches.booked_at::text,
      'fromBank', false
    )
  ) order by ranked_matches.suggestion_order), '[]'::jsonb)
  into duplicate_result
  from ranked_matches
  where ranked_matches.match_order = 1;

  return duplicate_result;
end;
$$;

revoke all on function public.get_finance_overview_snapshot(text, date) from public, anon;
revoke all on function public.get_finance_report_snapshot(text, date) from public, anon;
revoke all on function public.get_finance_transaction_page(text, integer, integer, text, text, text, date, date, bigint, bigint, text, boolean, text) from public, anon;
revoke all on function public.get_finance_duplicate_bookings(text, jsonb) from public, anon;
grant execute on function public.get_finance_overview_snapshot(text, date) to authenticated, service_role;
grant execute on function public.get_finance_report_snapshot(text, date) to authenticated, service_role;
grant execute on function public.get_finance_transaction_page(text, integer, integer, text, text, text, date, date, bigint, bigint, text, boolean, text) to authenticated, service_role;
grant execute on function public.get_finance_duplicate_bookings(text, jsonb) to authenticated, service_role;

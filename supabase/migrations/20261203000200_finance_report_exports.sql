-- A scalar result keeps the Data API row cap from truncating a CSV export.
create or replace function public.finance_report_export(p_organization_id text, p_receipts boolean)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
begin
  if p_organization_id is distinct from app_private.current_organization_id()
    or not app_private.has_role(p_organization_id, array['admin', 'supervisor']::public.app_role[]) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  if p_receipts then
    return (
      select coalesce(jsonb_agg(
        jsonb_build_array(receipt.file_name, receipt.review_status, receipt.transaction_id, receipt.created_at)
        order by receipt.created_at desc, receipt.id desc
      ), '[]'::jsonb)
      from public.receipts receipt
      where receipt.organization_id = p_organization_id
        and receipt.archived_at is null
    );
  end if;

  return (
    select coalesce(jsonb_agg(
      jsonb_build_array(
        booking.title,
        booking.type,
        (case when booking.type = 'expense' then -booking.amount_minor else booking.amount_minor end)::text,
        booking.currency,
        booking.booked_at,
        category.name,
        booking.origin,
        booking.external_transaction_id
      )
      order by booking.booked_at desc, booking.id desc
    ), '[]'::jsonb)
    from public.transactions booking
    left join public.categories category
      on category.id = booking.category_id and category.organization_id = booking.organization_id
    where booking.organization_id = p_organization_id
      and booking.status = 'posted'
      and booking.deleted_at is null
      and booking.superseded_at is null
      and booking.correction_role is distinct from 'reversal'
      and exists (
        select 1
        from public.wallets wallet
        where wallet.organization_id = booking.organization_id
          and wallet.type = 'cash'
          and wallet.status = 'active'
          and wallet.id in (booking.from_wallet_id, booking.to_wallet_id)
      )
  );
end;
$$;

revoke all on function public.finance_report_export(text, boolean) from public, anon;
grant execute on function public.finance_report_export(text, boolean) to authenticated;

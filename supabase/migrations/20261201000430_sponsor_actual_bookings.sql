-- Only workspace viewers who can also read the operational ledger may reconcile.
-- One snapshot for all linked, non-archived companies. No money or links are written.
create or replace function public.sponsor_actual_bookings(p_organization_id text)
returns jsonb
language sql stable security invoker
set search_path = ''
as $$
  select case when p_organization_id = app_private.current_organization_id()
    and app_private.can_workspace(p_organization_id, 'sponsoring', array['lead','member','viewer'])
    and app_private.has_role(p_organization_id, array['admin','supervisor']::public.app_role[])
  then (
    select coalesce(jsonb_agg(jsonb_build_object(
      'company_id', c.id, 'link_id', original.id, 'transaction_id', effective.id,
      'amount_minor', effective.amount_minor::text
    )), '[]'::jsonb)
    from public.sponsor_companies c
    join public.transactions original on original.id = c.ledger_transaction_id
      and original.organization_id = c.organization_id
    join public.transactions effective on effective.id = coalesce(original.superseded_by_transaction_id, original.id)
      and effective.organization_id = c.organization_id
    where c.organization_id = p_organization_id and c.archived_at is null
      and effective.status = 'posted' and effective.type = 'income'
      and effective.deleted_at is null and effective.superseded_at is null
      and effective.correction_role is distinct from 'reversal'
  ) else null end
$$;

revoke all on function public.sponsor_actual_bookings(text) from public, anon;
grant execute on function public.sponsor_actual_bookings(text) to authenticated;

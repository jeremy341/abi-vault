begin;

create or replace function public.review_receipt(
  p_organization_id text,
  p_receipt_id uuid,
  p_status text
)
returns void
language plpgsql
security definer
set search_path = public, app_private, pg_catalog
as $$
declare
  caller_id text := app_private.current_clerk_user_id();
  receipt_uploader text;
  transaction_creator text;
  four_eyes_enabled boolean;
  audit_reason text := 'Belegprüfung aktualisiert';
begin
  if p_organization_id <> app_private.current_organization_id()
    or not app_private.has_role(p_organization_id, array['admin', 'supervisor']::public.app_role[]) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if p_status not in ('approved', 'rejected', 'pending') then
    raise exception 'INVALID_RECEIPT_STATUS' using errcode = '22023';
  end if;

  if p_status = 'approved' then
    select receipt.uploaded_by, linked_transaction.created_by
    into receipt_uploader, transaction_creator
    from public.receipts receipt
    left join public.transactions linked_transaction
      on linked_transaction.id = receipt.transaction_id
     and linked_transaction.organization_id = p_organization_id
    where receipt.id = p_receipt_id
      and receipt.organization_id = p_organization_id
      and receipt.archived_at is null
    for update of receipt;

    if not found then raise exception 'RECEIPT_NOT_FOUND' using errcode = '23503'; end if;

    select control.four_eyes
    into four_eyes_enabled
    from app_private.finance_control(p_organization_id) control;

    if four_eyes_enabled
      and (caller_id = receipt_uploader or caller_id = transaction_creator) then
      if app_private.has_second_reviewer(p_organization_id, caller_id) then
        raise exception 'FOUR_EYES_REQUIRED' using errcode = '55000';
      end if;
      audit_reason := 'Ausnahme: keine zweite prüfberechtigte Person';
    end if;
  end if;

  perform set_config('app.audit_reason', audit_reason, true);
  update public.receipts
  set review_status = p_status,
      reviewed_by = caller_id,
      reviewed_at = now()
  where id = p_receipt_id
    and organization_id = p_organization_id
    and archived_at is null;
  if not found then raise exception 'RECEIPT_NOT_FOUND' using errcode = '23503'; end if;
end;
$$;

create or replace function public.update_receipt_metadata(
  p_organization_id text,
  p_receipt_id uuid,
  p_file_name text,
  p_transaction_id uuid
)
returns void
language plpgsql
security definer
set search_path = public, app_private, pg_catalog
as $$
declare
  uploader text;
  current_transaction_id uuid;
  current_review_status text;
  reset_review boolean;
begin
  if p_organization_id <> app_private.current_organization_id()
    or not app_private.has_role(p_organization_id, array['admin', 'supervisor']::public.app_role[]) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if length(btrim(coalesce(p_file_name, ''))) not between 1 and 255 then
    raise exception 'INVALID_RECEIPT_DATA' using errcode = '22023';
  end if;

  select uploaded_by, transaction_id, review_status
  into uploader, current_transaction_id, current_review_status
  from public.receipts
  where id = p_receipt_id
    and organization_id = p_organization_id
    and archived_at is null
  for update;
  if not found then raise exception 'RECEIPT_NOT_FOUND' using errcode = '23503'; end if;
  if uploader <> app_private.current_clerk_user_id()
    and not app_private.has_role(p_organization_id, array['admin']::public.app_role[]) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  perform app_private.assert_receipt_transaction(p_organization_id, p_transaction_id);
  reset_review := current_review_status = 'approved'
    and current_transaction_id is distinct from p_transaction_id;
  perform set_config(
    'app.audit_reason',
    case when reset_review then 'Beleg neu zugeordnet; Prüfung zurückgesetzt' else 'Belegdaten aktualisiert' end,
    true
  );
  update public.receipts
  set file_name = btrim(p_file_name),
      transaction_id = p_transaction_id,
      review_status = case when reset_review then 'pending' else review_status end,
      reviewed_by = case when reset_review then null else reviewed_by end,
      reviewed_at = case when reset_review then null else reviewed_at end
  where id = p_receipt_id
    and organization_id = p_organization_id
    and archived_at is null;
end;
$$;

-- Public PostgREST entry point for the protected defaults in app_private.finance_control().
create or replace function public.get_finance_controls()
returns table (
  four_eyes boolean,
  receipt_required_above_minor text,
  cash_count_confirm_above_minor text,
  receipt_reminder_days integer
)
language plpgsql
stable
security definer
set search_path = public, app_private, pg_catalog
as $$
declare
  target_organization_id text := app_private.current_organization_id();
begin
  if target_organization_id is null
    or not app_private.has_role(target_organization_id, array['admin', 'supervisor']::public.app_role[]) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  return query
    select control.four_eyes,
      control.receipt_required_above_minor::text,
      control.cash_count_confirm_above_minor::text,
      control.receipt_reminder_days
    from app_private.finance_control(target_organization_id) control;
end;
$$;

grant execute on function public.review_receipt(text, uuid, text) to authenticated;
grant execute on function public.update_receipt_metadata(text, uuid, text, uuid) to authenticated;
grant execute on function public.get_finance_controls() to authenticated;

commit;

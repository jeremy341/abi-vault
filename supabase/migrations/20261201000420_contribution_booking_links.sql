-- A link reconciles existing records. No RPC here writes to the ledger.
begin;
create table public.contribution_booking_links (
  id uuid primary key default gen_random_uuid(),
  organization_id text not null references public.committees(organization_id) on delete cascade,
  payment_id uuid not null references public.contribution_payments(id) on delete restrict,
  transaction_id uuid not null references public.transactions(id) on delete restrict,
  amount_minor bigint not null check (amount_minor > 0),
  linked_by text not null references public.profiles(clerk_user_id) on delete restrict,
  linked_at timestamptz not null default now(),
  released_at timestamptz,
  release_reason text check (release_reason in ('manual','payment_voided','booking_inactive')),
  check ((released_at is null) = (release_reason is null))
);
create unique index contribution_booking_active_payment on public.contribution_booking_links(payment_id) where released_at is null;
create index contribution_booking_active_deposit on public.contribution_booking_links(transaction_id) include (amount_minor) where released_at is null;

create index sponsor_companies_linked_booking on public.sponsor_companies(ledger_transaction_id) where ledger_transaction_id is not null;

alter table public.contribution_booking_links enable row level security;
revoke all on public.contribution_booking_links from public, anon, authenticated;
grant select on public.contribution_booking_links to authenticated;
create policy contribution_booking_managers on public.contribution_booking_links for select to authenticated using (
  organization_id = app_private.current_organization_id()
  and app_private.has_role(organization_id, array['admin','supervisor']::public.app_role[])
);
create trigger contribution_booking_link_audit after insert or update on public.contribution_booking_links
for each row execute function app_private.write_audit_log();

create function app_private.check_contribution_booking_manager(org text)
returns void language plpgsql stable set search_path = public, pg_catalog as $$
begin
  if org is distinct from app_private.current_organization_id()
    or not app_private.has_role(org, array['admin','supervisor']::public.app_role[]) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
end;
$$;

-- A goal designates use of funds, not their source. A sponsor pledge on the other hand
-- must not be reconciled a second time as a class payment.
create function app_private.contribution_income_available(t public.transactions)
returns bigint language sql stable set search_path = public, pg_catalog as $$
  select case when t.type = 'income' and t.status = 'posted' and t.deleted_at is null
    and t.superseded_at is null and t.correction_role is distinct from 'reversal'
    and coalesce(t.idempotency_key, '') not like 'sponsor-payment:%'
    and not exists (select 1 from public.sponsor_companies sc
      where sc.ledger_transaction_id in (t.id,t.correction_of_transaction_id))
    and not exists (select 1 from public.transactions original
      where original.id = t.correction_of_transaction_id and original.idempotency_key like 'sponsor-payment:%')
    then (t.amount_minor - coalesce((select sum(l.amount_minor) from public.contribution_booking_links l
      where l.transaction_id = t.id and l.released_at is null), 0))::bigint else null end
$$;

create function public.contribution_booking_candidates(
  p_organization_id text, p_payment_id uuid, p_query text default '', p_offset integer default 0
) returns table(transaction_id uuid, title text, booked_at date, wallet_name text, amount_minor bigint, remaining_minor bigint)
language plpgsql stable security definer set search_path = public, app_private, pg_catalog as $$
declare pay public.contribution_payments%rowtype;
begin
  perform app_private.check_contribution_booking_manager(p_organization_id);
  if p_offset is null or p_offset < 0 or length(coalesce(p_query,'')) > 120 then raise exception 'INVALID_INPUT'; end if;
  select p.* into pay from public.contribution_payments p
    join public.contribution_dues d on d.id = p.due_id join public.contribution_plans plan on plan.id = d.plan_id
    where p.organization_id = p_organization_id and p.id = p_payment_id and p.voided_at is null and plan.archived_at is null;
  if not found then raise exception 'PAYMENT_NOT_FOUND'; end if;

  return query select t.id, t.title, t.booked_at, w.name, t.amount_minor, b.remaining
    from public.transactions t join public.wallets w on w.id = t.to_wallet_id
    cross join lateral (select app_private.contribution_income_available(t) as remaining) b
    where t.organization_id = p_organization_id and t.type = 'income' and t.status = 'posted'
      and b.remaining >= pay.amount_minor
      and (strpos(lower(t.title), lower(btrim(coalesce(p_query,'')))) > 0
        or strpos(lower(w.name), lower(btrim(coalesce(p_query,'')))) > 0)
    order by abs(t.booked_at - pay.paid_on) nulls last, (b.remaining = pay.amount_minor) desc, t.id
    limit 26 offset p_offset;
end;
$$;

create function public.link_contribution_booking(p_organization_id text, p_payment_id uuid, p_transaction_id uuid)
returns uuid language plpgsql security definer set search_path = public, app_private, pg_catalog as $$
declare
  booking public.transactions%rowtype;
  pay public.contribution_payments%rowtype;
  current_link public.contribution_booking_links%rowtype;
  available bigint;
  link_id uuid;
begin
  perform app_private.check_contribution_booking_manager(p_organization_id);
  -- Serialize capacity checks on the deposit and competing attempts to link/void a payment.
  select * into booking from public.transactions where id = p_transaction_id and organization_id = p_organization_id for update;
  if not found then raise exception 'BOOKING_INELIGIBLE'; end if;
  select p.* into pay from public.contribution_payments p
    join public.contribution_dues d on d.id = p.due_id join public.contribution_plans plan on plan.id = d.plan_id
    where p.organization_id = p_organization_id and p.id = p_payment_id and p.voided_at is null and plan.archived_at is null
    for update of p for share of plan;
  if not found then raise exception 'PAYMENT_NOT_FOUND'; end if;
  select * into current_link from public.contribution_booking_links where payment_id = p_payment_id and released_at is null;
  if found then
    if current_link.transaction_id = p_transaction_id then return current_link.id; end if;
    raise exception 'PAYMENT_ALREADY_LINKED';
  end if;
  available := app_private.contribution_income_available(booking);
  if available is null then raise exception 'BOOKING_INELIGIBLE'; end if;
  if available < pay.amount_minor then raise exception 'BOOKING_CAPACITY'; end if;
  insert into public.contribution_booking_links(organization_id,payment_id,transaction_id,amount_minor,linked_by)
  values (p_organization_id,p_payment_id,p_transaction_id,pay.amount_minor,app_private.current_clerk_user_id())
  returning id into link_id;
  return link_id;
end;
$$;

create function public.release_contribution_booking(p_organization_id text, p_link_id uuid)
returns void language plpgsql security definer set search_path = public, app_private, pg_catalog as $$
begin
  perform app_private.check_contribution_booking_manager(p_organization_id);
  -- A stale dialog cannot release a replacement association.
  update public.contribution_booking_links set released_at = now(), release_reason = 'manual'
    where id = p_link_id and organization_id = p_organization_id and released_at is null;
  if not found then raise exception 'LINK_NOT_ACTIVE'; end if;
end;
$$;

-- Preserve history and existing ledger/void behavior; only release the association.
create function app_private.release_inactive_contribution_booking() returns trigger
language plpgsql security definer set search_path = public, pg_catalog as $$
begin
  if tg_table_name = 'contribution_payments' then
    update public.contribution_booking_links set released_at = now(), release_reason = 'payment_voided'
      where payment_id = new.id and released_at is null;
  else
    update public.contribution_booking_links set released_at = now(), release_reason = 'booking_inactive'
      where transaction_id = new.id and released_at is null;
  end if;
  return new;
end;
$$;
create trigger contribution_booking_after_void after update of voided_at on public.contribution_payments
for each row when (new.voided_at is not null) execute function app_private.release_inactive_contribution_booking();
create trigger contribution_booking_after_ledger_change after update of status, deleted_at, superseded_at, correction_role, type, amount_minor on public.transactions
for each row when (new.status <> 'posted' or new.type <> 'income' or new.deleted_at is not null
  or new.superseded_at is not null or new.correction_role = 'reversal' or new.amount_minor <> old.amount_minor)
execute function app_private.release_inactive_contribution_booking();

create function app_private.guard_sponsor_contribution_overlap() returns trigger
language plpgsql security definer set search_path = public, pg_catalog as $$
declare replacement uuid;
begin
  select superseded_by_transaction_id into replacement from public.transactions where id = new.ledger_transaction_id for update;
  if replacement is not null then perform 1 from public.transactions where id = replacement for update; end if;
  if exists (select 1 from public.contribution_booking_links where transaction_id in (new.ledger_transaction_id, replacement) and released_at is null) then
    raise exception 'BOOKING_IN_USE';
  end if;
  return new;
end;
$$;
create trigger sponsor_contribution_overlap before insert or update of ledger_transaction_id on public.sponsor_companies
for each row when (new.ledger_transaction_id is not null) execute function app_private.guard_sponsor_contribution_overlap();

revoke all on function app_private.check_contribution_booking_manager(text), app_private.contribution_income_available(public.transactions),
  app_private.guard_sponsor_contribution_overlap(), app_private.release_inactive_contribution_booking() from public, anon, authenticated;
revoke all on function public.contribution_booking_candidates(text,uuid,text,integer), public.link_contribution_booking(text,uuid,uuid),
  public.release_contribution_booking(text,uuid) from public, anon;
grant execute on function public.contribution_booking_candidates(text,uuid,text,integer), public.link_contribution_booking(text,uuid,uuid),
  public.release_contribution_booking(text,uuid) to authenticated;
commit;

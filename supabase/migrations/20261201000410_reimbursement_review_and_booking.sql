-- Private workflow only: never insert/update a ledger entry or initiate a transfer.
begin;

alter table app_private.reimbursement_requests
  add column correction_reason text check (char_length(btrim(correction_reason)) between 1 and 500),
  add column withdrawn_at timestamptz,
  add column receipt_revision uuid,
  add column revision integer not null default 1,
  add column transaction_id uuid unique references public.transactions(id) on delete restrict,
  add constraint reimbursement_state_exclusive check (num_nonnulls(completed_at, withdrawn_at, correction_reason) <= 1),
  add constraint reimbursement_link_after_payment check (transaction_id is null or completed_at is not null);

-- An upload token is single use: an older object cannot be made current while its cleanup is in flight.
create table app_private.reimbursement_used_uploads (
  request_id uuid references app_private.reimbursement_requests(id) on delete cascade,
  token uuid not null, primary key(request_id,token)
);
alter table app_private.reimbursement_used_uploads enable row level security;
revoke all on app_private.reimbursement_used_uploads from public,anon,authenticated,service_role;

-- Deliberately no payload column: no reason, note, filename, IBAN, or receipt in history.
create table app_private.reimbursement_events (
  sequence bigint generated always as identity primary key,
  request_id uuid not null references app_private.reimbursement_requests(id) on delete cascade,
  event text not null check (event in ('submitted','correction_requested','resubmitted','withdrawn','completed','linked','unlinked')),
  transaction_ref uuid, -- ID only, never transaction or payment details
  actor text not null,
  happened_at timestamptz not null default clock_timestamp()
);
create index reimbursement_events_request on app_private.reimbursement_events(request_id,sequence);
alter table app_private.reimbursement_events enable row level security;
revoke all on app_private.reimbursement_events from public, anon, authenticated, service_role;
insert into app_private.reimbursement_events (request_id,event,actor,happened_at)
  select id,'submitted',submitted_by,submitted_at from app_private.reimbursement_requests;
insert into app_private.reimbursement_events (request_id,event,actor,happened_at)
  select id,'completed',completed_by,completed_at from app_private.reimbursement_requests where completed_at is not null;

create function app_private.reimbursement_event() returns trigger
language plpgsql security definer set search_path = '' as $$
declare kind text;
begin
  if tg_op = 'INSERT' then kind := 'submitted';
  elsif new.withdrawn_at is distinct from old.withdrawn_at then kind := 'withdrawn';
  elsif new.completed_at is distinct from old.completed_at then kind := 'completed';
  elsif new.transaction_id is distinct from old.transaction_id then kind := case when new.transaction_id is null then 'unlinked' else 'linked' end;
  elsif new.correction_reason is distinct from old.correction_reason then
    kind := case when new.correction_reason is null then 'resubmitted' else 'correction_requested' end;
  else return new; end if;
  insert into app_private.reimbursement_events(request_id,event,actor,transaction_ref)
    values (new.id,kind,app_private.current_clerk_user_id(),
      case when kind='linked' then new.transaction_id when kind='unlinked' then old.transaction_id end);
  return new;
end;
$$;
create trigger reimbursement_log after insert or update on app_private.reimbursement_requests
  for each row execute function app_private.reimbursement_event();
revoke all on function app_private.reimbursement_event() from public, anon, authenticated, service_role;

create function app_private.reimbursement_expense_eligible(t public.transactions, org text, cents integer)
returns boolean language sql immutable set search_path = '' as $$
  select t.organization_id=org and t.amount_minor=cents and t.currency='EUR' and t.type='expense'
    and t.status='posted' and t.deleted_at is null and t.superseded_at is null and t.correction_role is distinct from 'reversal';
$$;
revoke all on function app_private.reimbursement_expense_eligible(public.transactions,text,integer) from public, anon, authenticated, service_role;

drop function public.get_reimbursement_for_review(text, uuid);
drop function public.list_reimbursements(text, uuid);
create function public.list_reimbursements(p_organization_id text, p_request_id uuid default null)
returns table (
  id uuid, amount_cents integer, note text, status text, submitted_at timestamptz,
  completed_at timestamptz, submitted_by_name text, is_own boolean, iban_last_four text,
  receipt_name text, receipt_mime_type text, receipt_revision uuid, revision integer,
  correction_reason text, transaction_id uuid, transaction_title text, transaction_current boolean
)
language sql stable security definer set search_path = '' as $$
  select r.id,r.amount_cents,r.note,case when r.completed_at is not null then 'completed'
      when r.withdrawn_at is not null then 'withdrawn' when r.correction_reason is not null then 'needs_correction'
      else 'pending' end,
    r.submitted_at,r.completed_at,p.display_name,r.submitted_by=app_private.current_clerk_user_id(),
    r.iban_last_four,r.receipt_name,r.receipt_mime_type,r.receipt_revision,r.revision,r.correction_reason,
    t.id,t.title,case when t.id is not null then app_private.reimbursement_expense_eligible(t,r.organization_id,r.amount_cents) end
  from app_private.reimbursement_requests r join public.profiles p on p.clerk_user_id=r.submitted_by
  left join public.transactions t on t.id=r.transaction_id and t.organization_id=r.organization_id
    and app_private.has_role(p_organization_id,array['admin']::public.app_role[])
  where r.organization_id=p_organization_id and (p_request_id is null or r.id=p_request_id)
    and p_organization_id=app_private.current_organization_id() and app_private.is_member(p_organization_id)
    and (r.submitted_by=app_private.current_clerk_user_id() or app_private.has_role(p_organization_id,array['admin']::public.app_role[]))
  order by r.submitted_at desc,r.id desc;
$$;
create function public.get_reimbursement_for_review(p_organization_id text, p_request_id uuid)
returns table (
  id uuid, amount_cents integer, note text, status text, submitted_at timestamptz,
  completed_at timestamptz, submitted_by_name text, is_own boolean, iban_last_four text,
  receipt_name text, receipt_mime_type text, receipt_revision uuid, revision integer,
  correction_reason text, transaction_id uuid, transaction_title text, transaction_current boolean, iban text
)
language sql stable security definer set search_path = '' as $$
  select r.*,case when r.status='pending' then d.iban end from public.list_reimbursements(p_organization_id,p_request_id) r
  left join app_private.reimbursement_payment_details d on d.request_id=r.id
  where p_request_id is not null and app_private.has_role(p_organization_id,array['admin']::public.app_role[]);
$$;
create function public.reimbursement_history(p_organization_id text, p_request_id uuid)
returns table(event text,happened_at timestamptz,actor_name text)
language sql stable security definer set search_path = '' as $$
  select e.event,e.happened_at,p.display_name from app_private.reimbursement_events e
  join public.list_reimbursements(p_organization_id,p_request_id) r on r.id=e.request_id
  left join public.profiles p on p.clerk_user_id=e.actor
  where p_request_id is not null order by e.sequence;
$$;

create function app_private.require_reimbursement_org(org text, admin_only boolean)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if app_private.current_clerk_user_id() is null or org is distinct from app_private.current_organization_id()
    or not coalesce(app_private.is_member(org), false)
    or (admin_only and not coalesce(app_private.has_role(org,array['admin']::public.app_role[]),false)) then
    raise exception 'REIMBURSEMENT_FORBIDDEN' using errcode='42501';
  end if;
end;
$$;
revoke all on function app_private.require_reimbursement_org(text,boolean) from public, anon, authenticated, service_role;

-- Explicit, version-checked transitions. Even an admin may not resubmit or withdraw someone else's claim.
create function public.review_reimbursement(p_organization_id text, p_request_id uuid, p_revision integer,
  p_action text, p_reason text default null)
returns boolean language plpgsql security definer set search_path = '' as $$
declare r app_private.reimbursement_requests;
begin
  perform app_private.require_reimbursement_org(p_organization_id,p_action <> 'withdraw');
  select * into r from app_private.reimbursement_requests where organization_id=p_organization_id and id=p_request_id
    and (p_action <> 'withdraw' or submitted_by=app_private.current_clerk_user_id()) for update;
  if not found or p_revision is distinct from r.revision or r.withdrawn_at is not null or r.completed_at is not null then return false; end if;
  if p_action='withdraw' then
    update app_private.reimbursement_requests set withdrawn_at=now(),correction_reason=null,revision=revision+1 where id=r.id;
    delete from app_private.reimbursement_payment_details where request_id=r.id;
  elsif p_action='request_correction' and r.correction_reason is null then
    if p_reason is null or char_length(btrim(p_reason)) not between 1 and 500 then
      raise exception 'REIMBURSEMENT_INVALID_INPUT' using errcode='22023';
    end if;
    update app_private.reimbursement_requests set correction_reason=btrim(p_reason),revision=revision+1 where id=r.id;
  elsif p_action='complete' and r.correction_reason is null then
    update app_private.reimbursement_requests set completed_at=now(),completed_by=app_private.current_clerk_user_id(),revision=revision+1 where id=r.id;
    delete from app_private.reimbursement_payment_details where request_id=r.id;
  else return false; end if;
  return true;
end;
$$;

-- Legacy API: still idempotent on a paid claim, but cannot skip a correction or pay a withdrawn claim.
create or replace function public.complete_reimbursement(p_organization_id text,p_request_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare r app_private.reimbursement_requests;
begin
  perform app_private.require_reimbursement_org(p_organization_id,true);
  select * into r from app_private.reimbursement_requests where organization_id=p_organization_id and id=p_request_id for update;
  if not found then return false; end if;
  if r.completed_at is not null then return true; end if;
  return public.review_reimbursement(p_organization_id,p_request_id,r.revision,'complete');
end;
$$;

create function public.resubmit_reimbursement(p_organization_id text,p_request_id uuid,p_revision integer,
  p_amount_cents integer,p_receipt_revision uuid default null,p_receipt_name text default null,
  p_receipt_mime_type text default null,p_receipt_size integer default null)
returns boolean language plpgsql security definer set search_path = '' as $$
declare r app_private.reimbursement_requests; obj text;
begin
  perform app_private.require_reimbursement_org(p_organization_id,false);
  select * into r from app_private.reimbursement_requests where organization_id=p_organization_id and id=p_request_id
    and submitted_by=app_private.current_clerk_user_id() for update;
  if not found or r.correction_reason is null or r.revision is distinct from p_revision then return false; end if;
  if p_amount_cents is null or p_amount_cents not between 1 and 99999999 then
    raise exception 'REIMBURSEMENT_INVALID_INPUT' using errcode='22023';
  end if;
  if p_receipt_revision is null then
    if num_nonnulls(p_receipt_name,p_receipt_mime_type,p_receipt_size) <> 0 or p_amount_cents=r.amount_cents then return false; end if;
  else
    if p_receipt_revision is not distinct from r.receipt_revision or p_receipt_name is null or
      char_length(btrim(p_receipt_name)) not between 1 and 120 or p_receipt_name ~ '[[:cntrl:]]' or
      p_receipt_mime_type is null or p_receipt_mime_type not in ('application/pdf','image/jpeg','image/png') or
      p_receipt_size is null or p_receipt_size not between 1 and 4194304 then
      raise exception 'REIMBURSEMENT_INVALID_INPUT' using errcode='22023';
    end if;
    insert into app_private.reimbursement_used_uploads(request_id,token) values(r.id,p_receipt_revision)
      on conflict do nothing;
    if not found then return false; end if;
    obj := app_private.reimbursement_receipt_path(p_organization_id||'/'||r.id::text,p_receipt_revision,p_receipt_mime_type);
    if not exists (select 1 from storage.objects o where o.bucket_id='reimbursement-receipts' and o.name=obj
      and o.metadata->>'mimetype'=p_receipt_mime_type and o.metadata->>'size'=p_receipt_size::text) then
      raise exception 'REIMBURSEMENT_RECEIPT_MISSING' using errcode='P0002';
    end if;
  end if;
  update app_private.reimbursement_requests set amount_cents=p_amount_cents,correction_reason=null,revision=revision+1,
    receipt_revision=coalesce(p_receipt_revision,receipt_revision), receipt_name=coalesce(btrim(p_receipt_name),receipt_name),
    receipt_mime_type=coalesce(p_receipt_mime_type,receipt_mime_type), receipt_size=coalesce(p_receipt_size,receipt_size)
    where id=r.id;
  return true;
end;
$$;

create function public.reimbursement_booking_choices(p_organization_id text,p_request_id uuid)
returns table(id uuid,title text,booked_at date,amount_minor bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform app_private.require_reimbursement_org(p_organization_id,true);
  return query select t.id,t.title,t.booked_at,t.amount_minor from public.transactions t
    join app_private.reimbursement_requests r on r.organization_id=t.organization_id
    where r.organization_id=p_organization_id and r.id=p_request_id and r.completed_at is not null and r.transaction_id is null
      and app_private.reimbursement_expense_eligible(t,p_organization_id,r.amount_cents)
      and not exists(select 1 from app_private.reimbursement_requests linked where linked.transaction_id=t.id)
    order by t.booked_at desc nulls last,t.id;
end;
$$;
create function public.link_reimbursement_booking(p_organization_id text,p_request_id uuid,p_revision integer,p_transaction_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare r app_private.reimbursement_requests;
begin
  perform app_private.require_reimbursement_org(p_organization_id,true);
  select * into r from app_private.reimbursement_requests where organization_id=p_organization_id and id=p_request_id for update;
  if not found or r.completed_at is null or r.transaction_id is not null or r.revision is distinct from p_revision then return false; end if;
  perform 1 from public.transactions t where t.id=p_transaction_id
    and app_private.reimbursement_expense_eligible(t,p_organization_id,r.amount_cents) for update;
  if not found then return false; end if;
  update app_private.reimbursement_requests set transaction_id=p_transaction_id,revision=revision+1 where id=r.id;
  return true;
exception when unique_violation then return false;
end;
$$;

create function public.unlink_reimbursement_booking(p_organization_id text,p_request_id uuid,p_revision integer)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  perform app_private.require_reimbursement_org(p_organization_id,true);
  update app_private.reimbursement_requests set transaction_id=null,revision=revision+1
    where organization_id=p_organization_id and id=p_request_id and revision=p_revision and transaction_id is not null;
  return found;
end;
$$;

revoke all on function public.list_reimbursements(text,uuid),public.get_reimbursement_for_review(text,uuid),
  public.reimbursement_history(text,uuid), public.review_reimbursement(text,uuid,integer,text,text),
  public.resubmit_reimbursement(text,uuid,integer,integer,uuid,text,text,integer),
  public.reimbursement_booking_choices(text,uuid),public.link_reimbursement_booking(text,uuid,integer,uuid),
  public.unlink_reimbursement_booking(text,uuid,integer)
  from public,anon,authenticated,service_role;
grant execute on function public.list_reimbursements(text,uuid),public.get_reimbursement_for_review(text,uuid),
  public.reimbursement_history(text,uuid), public.review_reimbursement(text,uuid,integer,text,text),
  public.resubmit_reimbursement(text,uuid,integer,integer,uuid,text,text,integer),
  public.reimbursement_booking_choices(text,uuid),public.link_reimbursement_booking(text,uuid,integer,uuid),
  public.unlink_reimbursement_booking(text,uuid,integer)
  to authenticated;
commit;

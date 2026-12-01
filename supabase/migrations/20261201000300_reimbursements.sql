-- Reimbursements record externally settled expenses. They do not move money or book ledger entries.
begin;

create table app_private.reimbursement_requests (
  id uuid primary key,
  organization_id text not null references public.committees(organization_id) on delete cascade,
  submitted_by text not null references public.profiles(clerk_user_id) on delete restrict,
  amount_cents integer not null check (amount_cents between 1 and 99999999),
  note text not null check (char_length(btrim(note)) between 1 and 1000),
  receipt_name text not null check (char_length(btrim(receipt_name)) between 1 and 120),
  receipt_mime_type text not null check (receipt_mime_type in ('application/pdf', 'image/jpeg', 'image/png')),
  receipt_size integer not null check (receipt_size between 1 and 4194304),
  iban_last_four text check (iban_last_four ~ '^[A-Z0-9]{4}$'),
  submitted_at timestamptz not null default now(),
  completed_at timestamptz,
  completed_by text references public.profiles(clerk_user_id) on delete restrict,
  constraint reimbursement_completion_pair check ((completed_at is null) = (completed_by is null))
);
create index reimbursement_requests_org_submitted on app_private.reimbursement_requests
  (organization_id, submitted_at desc, id desc);
create index reimbursement_requests_member_submitted on app_private.reimbursement_requests
  (organization_id, submitted_by, submitted_at desc, id desc);

-- Full IBANs never appear in the ordinary projection, the global audit log, or an exposed table.
-- Once the reimbursement is marked paid, the full IBAN is no longer needed.
create table app_private.reimbursement_payment_details (
  request_id uuid primary key references app_private.reimbursement_requests(id) on delete cascade,
  iban text not null check (iban ~ '^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$')
);
alter table app_private.reimbursement_requests enable row level security;
alter table app_private.reimbursement_payment_details enable row level security;
revoke all on app_private.reimbursement_requests, app_private.reimbursement_payment_details
  from public, anon, authenticated, service_role;

-- The server alone can upload/download via Storage. There are deliberately no user bucket policies.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('reimbursement-receipts', 'reimbursement-receipts', false, 4194304,
  array['application/pdf', 'image/jpeg', 'image/png']::text[]);

create function app_private.reimbursement_receipt_path(p_organization_id text, p_request_id uuid, p_mime text)
returns text
language sql immutable strict
set search_path = ''
as $$
  select p_organization_id || '/' || p_request_id::text ||
    case p_mime when 'application/pdf' then '.pdf' when 'image/jpeg' then '.jpg' when 'image/png' then '.png' end;
$$;

-- ISO 13616 mod-97 over the rearranged IBAN, without lossy integer conversion.
create function app_private.reimbursement_iban_valid(p_iban text)
returns boolean
language plpgsql immutable strict
set search_path = ''
as $$
declare
  reordered text;
  digit text;
  number integer;
  remainder integer := 0;
  position integer;
begin
  if p_iban !~ '^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$' or
    (left(p_iban, 2) = 'DE' and p_iban !~ '^DE[0-9]{20}$') then
    return false;
  end if;
  reordered := substr(p_iban, 5) || left(p_iban, 4);
  for position in 1..length(reordered) loop
    digit := substr(reordered, position, 1);
    if digit between '0' and '9' then
      remainder := mod(remainder * 10 + digit::integer, 97);
    else
      number := ascii(digit) - 55;
      remainder := mod(remainder * 100 + number, 97);
    end if;
  end loop;
  return remainder = 1;
end;
$$;
revoke all on function app_private.reimbursement_receipt_path(text, uuid, text),
  app_private.reimbursement_iban_valid(text) from public, anon, authenticated, service_role;

create function public.submit_reimbursement(
  p_organization_id text, p_request_id uuid, p_amount_cents integer, p_note text,
  p_iban text, p_receipt_name text, p_receipt_mime_type text, p_receipt_size integer
)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  actor text := app_private.current_clerk_user_id();
begin
  if actor is null or p_organization_id is distinct from app_private.current_organization_id() or
    not coalesce(app_private.is_member(p_organization_id), false) then
    raise exception 'REIMBURSEMENT_FORBIDDEN' using errcode = '42501';
  end if;
  if p_request_id is null or p_amount_cents is null or p_amount_cents not between 1 and 99999999 or
    p_note is null or char_length(btrim(p_note)) not between 1 and 1000 or
    (p_iban is not null and not app_private.reimbursement_iban_valid(p_iban)) or
    p_receipt_name is null or char_length(btrim(p_receipt_name)) not between 1 and 120 or
    p_receipt_name ~ '[[:cntrl:]]' or
    p_receipt_mime_type is null or p_receipt_mime_type not in ('application/pdf', 'image/jpeg', 'image/png') or
    p_receipt_size is null or p_receipt_size not between 1 and 4194304 then
    raise exception 'REIMBURSEMENT_INVALID_INPUT' using errcode = '22023';
  end if;
  if not exists (
    select 1 from storage.objects object
    where object.bucket_id = 'reimbursement-receipts'
      and object.name = app_private.reimbursement_receipt_path(p_organization_id, p_request_id, p_receipt_mime_type)
      and object.metadata ->> 'mimetype' = p_receipt_mime_type
      and object.metadata ->> 'size' = p_receipt_size::text
  ) then
    raise exception 'REIMBURSEMENT_RECEIPT_MISSING' using errcode = 'P0002';
  end if;
  insert into app_private.reimbursement_requests (
    id, organization_id, submitted_by, amount_cents, note, receipt_name, receipt_mime_type, receipt_size, iban_last_four
  ) values (
    p_request_id, p_organization_id, actor, p_amount_cents, btrim(p_note), btrim(p_receipt_name),
    p_receipt_mime_type, p_receipt_size, right(p_iban, 4)
  );
  if p_iban is not null then
    insert into app_private.reimbursement_payment_details (request_id, iban) values (p_request_id, p_iban);
  end if;
end;
$$;

create function public.list_reimbursements(p_organization_id text, p_request_id uuid default null)
returns table (
  id uuid, amount_cents integer, note text, status text, submitted_at timestamptz,
  completed_at timestamptz, submitted_by_name text, is_own boolean, iban_last_four text, receipt_name text, receipt_mime_type text
)
language sql stable security definer
set search_path = ''
as $$
  select request.id, request.amount_cents, request.note,
    case when request.completed_at is null then 'pending' else 'completed' end,
    request.submitted_at, request.completed_at, profile.display_name,
    request.submitted_by = app_private.current_clerk_user_id(), request.iban_last_four,
    request.receipt_name, request.receipt_mime_type
  from app_private.reimbursement_requests request
  join public.profiles profile on profile.clerk_user_id = request.submitted_by
  where request.organization_id = p_organization_id
    and (p_request_id is null or request.id = p_request_id)
    and request.organization_id = app_private.current_organization_id()
    and app_private.is_member(p_organization_id)
    and (request.submitted_by = app_private.current_clerk_user_id()
      or app_private.has_role(p_organization_id, array['admin']::public.app_role[]))
  order by request.submitted_at desc, request.id desc;
$$;

create function public.get_reimbursement_for_review(p_organization_id text, p_request_id uuid)
returns table (
  id uuid, amount_cents integer, note text, status text, submitted_at timestamptz,
  completed_at timestamptz, submitted_by_name text, is_own boolean, iban_last_four text,
  receipt_name text, receipt_mime_type text, iban text
)
language sql stable security definer
set search_path = ''
as $$
  select request.*, detail.iban
  from public.list_reimbursements(p_organization_id, p_request_id) request
  left join app_private.reimbursement_payment_details detail on detail.request_id = request.id
  where p_request_id is not null
    and p_organization_id = app_private.current_organization_id()
    and app_private.has_role(p_organization_id, array['admin']::public.app_role[]);
$$;

create function public.complete_reimbursement(p_organization_id text, p_request_id uuid)
returns boolean
language plpgsql security definer
set search_path = ''
as $$
declare
  completed timestamptz;
begin
  if p_organization_id is distinct from app_private.current_organization_id() or
    not coalesce(app_private.has_role(p_organization_id, array['admin']::public.app_role[]), false) then
    raise exception 'REIMBURSEMENT_FORBIDDEN' using errcode = '42501';
  end if;
  select request.completed_at into completed from app_private.reimbursement_requests request
  where request.organization_id = p_organization_id and request.id = p_request_id
  for update;
  if not found then return false; end if;
  if completed is null then
    update app_private.reimbursement_requests
      set completed_at = now(), completed_by = app_private.current_clerk_user_id()
      where organization_id = p_organization_id and id = p_request_id;
    delete from app_private.reimbursement_payment_details where request_id = p_request_id;
  end if;
  return true;
end;
$$;

revoke all on function public.submit_reimbursement(text, uuid, integer, text, text, text, text, integer),
  public.list_reimbursements(text, uuid), public.get_reimbursement_for_review(text, uuid),
  public.complete_reimbursement(text, uuid) from public, anon, authenticated, service_role;
grant execute on function public.submit_reimbursement(text, uuid, integer, text, text, text, text, integer),
  public.list_reimbursements(text, uuid), public.get_reimbursement_for_review(text, uuid),
  public.complete_reimbursement(text, uuid) to authenticated;

commit;

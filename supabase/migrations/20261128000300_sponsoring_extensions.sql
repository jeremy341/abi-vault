-- Sponsoring, second round: goal, packages, several contacts per company, templates,
-- documents, and the link from a paid pledge to a Finanzen booking.
--
-- Read: lead, member, viewer. Write: lead, member, except where noted.
-- Goal and packages define what the committee promises: lead only.

begin;

-- ---------------------------------------------------------------- goal (one row per class)
create table public.sponsoring_settings (
  organization_id text primary key references public.committees(organization_id) on delete cascade,
  goal_amount_minor bigint check (goal_amount_minor is null or goal_amount_minor > 0),
  goal_deadline date,
  updated_by text references public.profiles(clerk_user_id) on delete set null,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- packages
create table public.sponsor_packages (
  id uuid primary key default gen_random_uuid(),
  organization_id text not null references public.committees(organization_id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 80),
  amount_minor bigint not null check (amount_minor >= 0),
  benefits text check (length(benefits) <= 1000),
  sort_order integer not null default 0,
  created_by text not null references public.profiles(clerk_user_id) on delete restrict,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index sponsor_packages_org_idx on public.sponsor_packages (organization_id, sort_order) where archived_at is null;

-- ---------------------------------------------------------------- company links
alter table public.sponsor_companies
  add column package_id uuid references public.sponsor_packages(id) on delete set null,
  add column ledger_transaction_id uuid references public.transactions(id) on delete set null;

-- A booking link must point at a booking of the same class.
create or replace function app_private.guard_sponsor_links()
returns trigger
language plpgsql
security definer
set search_path = public, app_private, pg_catalog
as $$
begin
  if new.ledger_transaction_id is not null and not exists (
    select 1 from public.transactions t
    where t.id = new.ledger_transaction_id and t.organization_id = new.organization_id
  ) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if new.package_id is not null and not exists (
    select 1 from public.sponsor_packages p
    where p.id = new.package_id and p.organization_id = new.organization_id
  ) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger sponsor_companies_guard_links
before insert or update on public.sponsor_companies
for each row execute function app_private.guard_sponsor_links();

-- ---------------------------------------------------------------- contacts
create table public.sponsor_contacts (
  id uuid primary key default gen_random_uuid(),
  organization_id text not null references public.committees(organization_id) on delete cascade,
  company_id uuid not null references public.sponsor_companies(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 120),
  role text check (length(role) <= 120),
  email text check (length(email) <= 200),
  phone text check (length(phone) <= 60),
  is_primary boolean not null default false,
  created_by text not null references public.profiles(clerk_user_id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index sponsor_contacts_company_idx on public.sponsor_contacts (company_id);
create unique index sponsor_contacts_one_primary on public.sponsor_contacts (company_id) where is_primary;

-- Companies created before this migration keep their single contact.
insert into public.sponsor_contacts (organization_id, company_id, name, email, phone, is_primary, created_by)
select organization_id, id, btrim(contact_name), nullif(btrim(contact_email), ''), nullif(btrim(contact_phone), ''), true, created_by
from public.sponsor_companies
where btrim(coalesce(contact_name, '')) <> '';

-- ---------------------------------------------------------------- templates
create table public.sponsor_templates (
  id uuid primary key default gen_random_uuid(),
  organization_id text not null references public.committees(organization_id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 80),
  kind text not null check (kind in ('email', 'letter')),
  subject text check (length(subject) <= 200),
  body text not null check (length(btrim(body)) between 1 and 8000),
  created_by text not null references public.profiles(clerk_user_id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index sponsor_templates_org_idx on public.sponsor_templates (organization_id, kind);

-- ---------------------------------------------------------------- documents
create table public.sponsor_documents (
  id uuid primary key default gen_random_uuid(),
  organization_id text not null references public.committees(organization_id) on delete cascade,
  company_id uuid not null references public.sponsor_companies(id) on delete cascade,
  storage_path text not null unique,
  file_name text not null check (length(btrim(file_name)) between 1 and 255),
  mime_type text not null check (mime_type in ('application/pdf', 'image/jpeg', 'image/png')),
  file_size_bytes integer not null check (file_size_bytes between 1 and 10485760),
  kind text not null default 'other' check (kind in ('letter', 'pledge', 'logo', 'other')),
  uploaded_by text not null references public.profiles(clerk_user_id) on delete restrict,
  created_at timestamptz not null default now()
);
create index sponsor_documents_company_idx on public.sponsor_documents (company_id, created_at desc);

-- ---------------------------------------------------------------- triggers
create trigger sponsor_packages_touch_updated_at before update on public.sponsor_packages
for each row execute function app_private.touch_updated_at();
create trigger sponsor_contacts_touch_updated_at before update on public.sponsor_contacts
for each row execute function app_private.touch_updated_at();
create trigger sponsor_templates_touch_updated_at before update on public.sponsor_templates
for each row execute function app_private.touch_updated_at();
create trigger sponsoring_settings_touch_updated_at before update on public.sponsoring_settings
for each row execute function app_private.touch_updated_at();

create trigger sponsor_packages_audit after insert or update or delete on public.sponsor_packages
for each row execute function app_private.write_audit_log();
create trigger sponsor_contacts_audit after insert or update or delete on public.sponsor_contacts
for each row execute function app_private.write_audit_log();
create trigger sponsor_templates_audit after insert or update or delete on public.sponsor_templates
for each row execute function app_private.write_audit_log();
create trigger sponsor_documents_audit after insert or update or delete on public.sponsor_documents
for each row execute function app_private.write_audit_log();
create trigger sponsoring_settings_audit after insert or update or delete on public.sponsoring_settings
for each row execute function app_private.write_audit_log();

-- ---------------------------------------------------------------- policies
alter table public.sponsoring_settings enable row level security;
alter table public.sponsor_packages enable row level security;
alter table public.sponsor_contacts enable row level security;
alter table public.sponsor_templates enable row level security;
alter table public.sponsor_documents enable row level security;

-- settings
create policy sponsoring_settings_select on public.sponsoring_settings for select to authenticated
  using (organization_id = app_private.current_organization_id()
    and app_private.can_workspace(organization_id, 'sponsoring', array['lead', 'member', 'viewer']));
create policy sponsoring_settings_insert on public.sponsoring_settings for insert to authenticated
  with check (organization_id = app_private.current_organization_id()
    and app_private.can_workspace(organization_id, 'sponsoring', array['lead']));
create policy sponsoring_settings_update on public.sponsoring_settings for update to authenticated
  using (organization_id = app_private.current_organization_id()
    and app_private.can_workspace(organization_id, 'sponsoring', array['lead']))
  with check (organization_id = app_private.current_organization_id()
    and app_private.can_workspace(organization_id, 'sponsoring', array['lead']));

-- packages
create policy sponsor_packages_select on public.sponsor_packages for select to authenticated
  using (organization_id = app_private.current_organization_id()
    and app_private.can_workspace(organization_id, 'sponsoring', array['lead', 'member', 'viewer']));
create policy sponsor_packages_insert on public.sponsor_packages for insert to authenticated
  with check (organization_id = app_private.current_organization_id()
    and created_by = app_private.current_clerk_user_id()
    and app_private.can_workspace(organization_id, 'sponsoring', array['lead']));
create policy sponsor_packages_update on public.sponsor_packages for update to authenticated
  using (organization_id = app_private.current_organization_id()
    and app_private.can_workspace(organization_id, 'sponsoring', array['lead']))
  with check (organization_id = app_private.current_organization_id()
    and app_private.can_workspace(organization_id, 'sponsoring', array['lead']));

-- contacts
create policy sponsor_contacts_select on public.sponsor_contacts for select to authenticated
  using (organization_id = app_private.current_organization_id()
    and app_private.can_workspace(organization_id, 'sponsoring', array['lead', 'member', 'viewer']));
create policy sponsor_contacts_insert on public.sponsor_contacts for insert to authenticated
  with check (organization_id = app_private.current_organization_id()
    and created_by = app_private.current_clerk_user_id()
    and app_private.can_workspace(organization_id, 'sponsoring', array['lead', 'member'])
    and exists (select 1 from public.sponsor_companies c
      where c.id = company_id and c.organization_id = sponsor_contacts.organization_id));
create policy sponsor_contacts_update on public.sponsor_contacts for update to authenticated
  using (organization_id = app_private.current_organization_id()
    and app_private.can_workspace(organization_id, 'sponsoring', array['lead', 'member']))
  with check (organization_id = app_private.current_organization_id()
    and app_private.can_workspace(organization_id, 'sponsoring', array['lead', 'member']));
create policy sponsor_contacts_delete on public.sponsor_contacts for delete to authenticated
  using (organization_id = app_private.current_organization_id()
    and app_private.can_workspace(organization_id, 'sponsoring', array['lead', 'member']));

-- templates
create policy sponsor_templates_select on public.sponsor_templates for select to authenticated
  using (organization_id = app_private.current_organization_id()
    and app_private.can_workspace(organization_id, 'sponsoring', array['lead', 'member', 'viewer']));
create policy sponsor_templates_insert on public.sponsor_templates for insert to authenticated
  with check (organization_id = app_private.current_organization_id()
    and created_by = app_private.current_clerk_user_id()
    and app_private.can_workspace(organization_id, 'sponsoring', array['lead', 'member']));
create policy sponsor_templates_update on public.sponsor_templates for update to authenticated
  using (organization_id = app_private.current_organization_id()
    and app_private.can_workspace(organization_id, 'sponsoring', array['lead', 'member']))
  with check (organization_id = app_private.current_organization_id()
    and app_private.can_workspace(organization_id, 'sponsoring', array['lead', 'member']));
create policy sponsor_templates_delete on public.sponsor_templates for delete to authenticated
  using (organization_id = app_private.current_organization_id()
    and (app_private.can_workspace(organization_id, 'sponsoring', array['lead'])
      or (created_by = app_private.current_clerk_user_id()
        and app_private.can_workspace(organization_id, 'sponsoring', array['member']))));

-- documents
create policy sponsor_documents_select on public.sponsor_documents for select to authenticated
  using (organization_id = app_private.current_organization_id()
    and app_private.can_workspace(organization_id, 'sponsoring', array['lead', 'member', 'viewer']));
create policy sponsor_documents_insert on public.sponsor_documents for insert to authenticated
  with check (organization_id = app_private.current_organization_id()
    and uploaded_by = app_private.current_clerk_user_id()
    and app_private.can_workspace(organization_id, 'sponsoring', array['lead', 'member'])
    and exists (select 1 from public.sponsor_companies c
      where c.id = company_id and c.organization_id = sponsor_documents.organization_id));
create policy sponsor_documents_delete on public.sponsor_documents for delete to authenticated
  using (organization_id = app_private.current_organization_id()
    and (app_private.can_workspace(organization_id, 'sponsoring', array['lead'])
      or (uploaded_by = app_private.current_clerk_user_id()
        and app_private.can_workspace(organization_id, 'sponsoring', array['member']))));

-- ---------------------------------------------------------------- storage
-- Files live at <organization_id>/<company_id>/<uuid>-<name>.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('sponsor-documents', 'sponsor-documents', false, 10485760,
  array['application/pdf', 'image/jpeg', 'image/png']::text[])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy sponsor_documents_storage_select on storage.objects for select to authenticated
  using (bucket_id = 'sponsor-documents'
    and app_private.can_workspace(split_part(name, '/', 1), 'sponsoring', array['lead', 'member', 'viewer']));
create policy sponsor_documents_storage_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'sponsor-documents'
    and app_private.can_workspace(split_part(name, '/', 1), 'sponsoring', array['lead', 'member']));
create policy sponsor_documents_storage_delete on storage.objects for delete to authenticated
  using (bucket_id = 'sponsor-documents'
    and app_private.can_workspace(split_part(name, '/', 1), 'sponsoring', array['lead', 'member']));

-- ---------------------------------------------------------------- grants
revoke all on public.sponsoring_settings, public.sponsor_packages, public.sponsor_contacts,
  public.sponsor_templates, public.sponsor_documents from anon, authenticated;
grant select, insert, update on public.sponsoring_settings to authenticated;
grant select, insert, update on public.sponsor_packages to authenticated;
grant select, insert, update, delete on public.sponsor_contacts to authenticated;
grant select, insert, update, delete on public.sponsor_templates to authenticated;
grant select, insert, delete on public.sponsor_documents to authenticated;
grant all on public.sponsoring_settings, public.sponsor_packages, public.sponsor_contacts,
  public.sponsor_templates, public.sponsor_documents to service_role;

commit;

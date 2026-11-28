-- Sponsoring hardening: ownership columns stay as written.
--
-- Found by supabase/tests/sponsoring_rls.sql: a lead could rewrite packages.created_by,
-- a member could rewrite contacts/templates.created_by, and a member could move a
-- contact to a company of another class. Companies are archived, never hard-deleted.

begin;

create or replace function app_private.guard_sponsor_immutable()
returns trigger
language plpgsql
security definer
set search_path = public, app_private, pg_catalog
as $$
begin
  if new.organization_id is distinct from old.organization_id
    or (to_jsonb(new) ? 'created_by' and to_jsonb(new)->>'created_by' is distinct from to_jsonb(old)->>'created_by')
    or (to_jsonb(new) ? 'company_id' and to_jsonb(new)->>'company_id' is distinct from to_jsonb(old)->>'company_id') then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger sponsor_packages_guard_immutable before update on public.sponsor_packages
for each row execute function app_private.guard_sponsor_immutable();
create trigger sponsor_contacts_guard_immutable before update on public.sponsor_contacts
for each row execute function app_private.guard_sponsor_immutable();
create trigger sponsor_templates_guard_immutable before update on public.sponsor_templates
for each row execute function app_private.guard_sponsor_immutable();

commit;

-- Workspaces: one place per committee besides Finanzen, each with its own members and roles.
--
-- Finanzen stays as it is and is governed by the class role (admin, supervisor, student).
-- Every other workspace is governed by a workspace role: lead, member or viewer.
-- An admin of the class counts as lead in every workspace. Nobody else gets in without a membership.

begin;

create type public.workspace_role as enum ('lead', 'member', 'viewer');

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  organization_id text not null references public.committees(organization_id) on delete cascade,
  key text not null check (key ~ '^[a-z][a-z0-9-]{1,30}$'),
  name text not null check (length(btrim(name)) between 1 and 60),
  created_at timestamptz not null default now(),
  unique (organization_id, key)
);

create table public.workspace_memberships (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  organization_id text not null references public.committees(organization_id) on delete cascade,
  clerk_user_id text not null references public.profiles(clerk_user_id) on delete cascade,
  role public.workspace_role not null,
  created_by text references public.profiles(clerk_user_id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (workspace_id, clerk_user_id)
);
create index workspace_memberships_user_idx on public.workspace_memberships (organization_id, clerk_user_id);

create trigger workspace_memberships_touch_updated_at
before update on public.workspace_memberships
for each row execute function app_private.touch_updated_at();

create trigger workspace_memberships_audit
after insert or update or delete on public.workspace_memberships
for each row execute function app_private.write_audit_log();

-- ---------------------------------------------------------------- who is what, where
-- The role of the signed-in person in one workspace, or null when they have no access.
-- A locked or banned person has none (is_member already says so).
create or replace function app_private.workspace_role_of(target_organization_id text, target_key text)
returns text
language sql
stable
security definer
set search_path = public, app_private, pg_catalog
as $$
  select case
    when not app_private.is_member(target_organization_id) then null
    when app_private.has_role(target_organization_id, array['admin']::public.app_role[]) then 'lead'
    else (
      select membership.role::text
      from public.workspace_memberships membership
      join public.workspaces workspace on workspace.id = membership.workspace_id
      where workspace.organization_id = target_organization_id
        and workspace.key = target_key
        and membership.clerk_user_id = app_private.current_clerk_user_id()
    )
  end;
$$;

create or replace function app_private.can_workspace(target_organization_id text, target_key text, allowed_roles text[])
returns boolean
language sql
stable
security definer
set search_path = public, app_private, pg_catalog
as $$
  select coalesce(app_private.workspace_role_of(target_organization_id, target_key) = any(allowed_roles), false);
$$;

-- What the interface asks: every workspace the signed-in person may enter, and as what.
create or replace function public.my_workspaces(p_organization_id text)
returns table (key text, name text, role text)
language sql
stable
security definer
set search_path = public, app_private, pg_catalog
as $$
  select workspace.key, workspace.name, app_private.workspace_role_of(workspace.organization_id, workspace.key)
  from public.workspaces workspace
  where workspace.organization_id = p_organization_id
    and p_organization_id = app_private.current_organization_id()
    and app_private.workspace_role_of(workspace.organization_id, workspace.key) is not null
  order by workspace.created_at, workspace.name;
$$;

-- ---------------------------------------------------------------- policies
alter table public.workspaces enable row level security;
alter table public.workspace_memberships enable row level security;

create policy workspaces_select on public.workspaces
  for select to authenticated
  using (
    organization_id = app_private.current_organization_id()
    and app_private.workspace_role_of(organization_id, key) is not null
  );

-- Everyone in a workspace sees who else is in it.
create policy workspace_memberships_select on public.workspace_memberships
  for select to authenticated
  using (
    organization_id = app_private.current_organization_id()
    and exists (
      select 1 from public.workspaces workspace
      where workspace.id = workspace_id
        and app_private.workspace_role_of(workspace.organization_id, workspace.key) is not null
    )
  );

-- ---------------------------------------------------------------- managing a team
-- Leads and admins decide who is in a workspace. A person must already be in the class.
create or replace function public.set_workspace_member(
  p_organization_id text,
  p_workspace_key text,
  p_clerk_user_id text,
  p_role text
)
returns void
language plpgsql
security definer
set search_path = public, app_private, pg_catalog
as $$
declare
  target_workspace uuid;
begin
  if p_organization_id is distinct from app_private.current_organization_id()
    or not app_private.can_workspace(p_organization_id, p_workspace_key, array['lead']) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if p_role not in ('lead', 'member', 'viewer') then
    raise exception 'INVALID_ROLE' using errcode = '22023';
  end if;
  if p_clerk_user_id = app_private.current_clerk_user_id() then
    raise exception 'SELF_CHANGE_NOT_ALLOWED' using errcode = '55000';
  end if;

  select id into target_workspace from public.workspaces
  where organization_id = p_organization_id and key = p_workspace_key;
  if target_workspace is null then
    raise exception 'WORKSPACE_NOT_FOUND' using errcode = '23503';
  end if;
  if not exists (
    select 1 from public.committee_memberships membership
    where membership.organization_id = p_organization_id
      and membership.clerk_user_id = p_clerk_user_id
      and membership.status = 'active'
  ) then
    raise exception 'MEMBERSHIP_NOT_FOUND' using errcode = '23503';
  end if;

  insert into public.workspace_memberships (workspace_id, organization_id, clerk_user_id, role, created_by)
  values (target_workspace, p_organization_id, p_clerk_user_id, p_role::public.workspace_role, app_private.current_clerk_user_id())
  on conflict (workspace_id, clerk_user_id) do update set role = excluded.role;
end;
$$;

create or replace function public.remove_workspace_member(
  p_organization_id text,
  p_workspace_key text,
  p_clerk_user_id text
)
returns void
language plpgsql
security definer
set search_path = public, app_private, pg_catalog
as $$
begin
  if p_organization_id is distinct from app_private.current_organization_id()
    or not app_private.can_workspace(p_organization_id, p_workspace_key, array['lead']) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if p_clerk_user_id = app_private.current_clerk_user_id() then
    raise exception 'SELF_CHANGE_NOT_ALLOWED' using errcode = '55000';
  end if;

  delete from public.workspace_memberships membership
  using public.workspaces workspace
  where workspace.id = membership.workspace_id
    and workspace.organization_id = p_organization_id
    and workspace.key = p_workspace_key
    and membership.clerk_user_id = p_clerk_user_id;
  if not found then
    raise exception 'MEMBERSHIP_NOT_FOUND' using errcode = '23503';
  end if;
end;
$$;

-- ---------------------------------------------------------------- default workspaces
-- Every class gets the Sponsoring workspace. Nobody is in it yet except the admins.
create or replace function app_private.create_default_workspaces()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
begin
  insert into public.workspaces (organization_id, key, name)
  values (new.organization_id, 'sponsoring', 'Sponsoring')
  on conflict (organization_id, key) do nothing;
  return new;
end;
$$;

create trigger committees_default_workspaces
after insert on public.committees
for each row execute function app_private.create_default_workspaces();

insert into public.workspaces (organization_id, key, name)
select organization_id, 'sponsoring', 'Sponsoring' from public.committees
on conflict (organization_id, key) do nothing;

-- ---------------------------------------------------------------- grants
revoke all on public.workspaces, public.workspace_memberships from anon, authenticated;
grant select on public.workspaces, public.workspace_memberships to authenticated;
grant all on public.workspaces, public.workspace_memberships to service_role;

grant execute on function app_private.workspace_role_of(text, text) to authenticated, service_role;
grant execute on function app_private.can_workspace(text, text, text[]) to authenticated, service_role;
revoke all on function public.my_workspaces(text) from public, anon;
revoke all on function public.set_workspace_member(text, text, text, text) from public, anon;
revoke all on function public.remove_workspace_member(text, text, text) from public, anon;
grant execute on function public.my_workspaces(text) to authenticated;
grant execute on function public.set_workspace_member(text, text, text, text) to authenticated;
grant execute on function public.remove_workspace_member(text, text, text) to authenticated;

commit;

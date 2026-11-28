-- Lets the app ask "is there someone else who could do the second check?" without a
-- service-role read of other people's memberships. Returns only a yes or no.

begin;

create or replace function public.has_second_finance_reviewer(p_organization_id text)
returns boolean
language plpgsql
stable
security definer
set search_path = public, app_private, pg_catalog
as $$
begin
  if p_organization_id <> app_private.current_organization_id()
    or not app_private.has_role(p_organization_id, array['admin', 'supervisor']::public.app_role[]) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  return app_private.has_second_reviewer(p_organization_id, app_private.current_clerk_user_id());
end;
$$;

revoke all on function public.has_second_finance_reviewer(text) from public, anon;
grant execute on function public.has_second_finance_reviewer(text) to authenticated;

commit;

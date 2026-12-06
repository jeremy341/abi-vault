-- Once a class reaches a new calendar year, keep its booking periods available
-- without running Clerk provisioning or doing writes on ordinary dashboard reads.
create or replace function public.dashboard_workspaces(p_organization_id text)
returns table (key text, name text, role text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  calendar_year smallint := extract(year from timezone('UTC', now()))::smallint;
begin
  if p_organization_id = app_private.current_organization_id()
    and app_private.has_role(p_organization_id, array['admin', 'supervisor']::public.app_role[])
    and (
      select count(*) from public.accounting_periods period
      where period.organization_id = p_organization_id and period.year = calendar_year
    ) < 12 then
    insert into public.accounting_periods (organization_id, year, month)
    select p_organization_id, calendar_year, month_number::smallint
    from generate_series(1, 12) month_number
    order by month_number
    on conflict (organization_id, year, month) do nothing;
  end if;

  return query select workspace.key, workspace.name, workspace.role
  from public.my_workspaces(p_organization_id) workspace;
end;
$$;

revoke all on function public.dashboard_workspaces(text) from public, anon;
grant execute on function public.dashboard_workspaces(text) to authenticated;

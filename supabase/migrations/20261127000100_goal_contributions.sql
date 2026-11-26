-- Savings goals: only bookings that are still in effect count, and a wrong
-- allocation can be taken back.

begin;

create or replace view public.transparency_goal_progress
with (security_invoker = false)
as
select
  goal.id,
  goal.organization_id,
  goal.title,
  goal.target_amount_minor,
  goal.deadline,
  goal.status,
  goal.visibility,
  coalesce(sum(contribution.allocated_amount_minor) filter (where booking.id is not null), 0)::bigint
    as saved_amount_minor
from public.fundraising_goals goal
left join public.goal_contributions contribution on contribution.goal_id = goal.id
left join public.transactions booking
  on booking.id = contribution.transaction_id
  and booking.status = 'posted'
  and booking.deleted_at is null
  and booking.superseded_at is null
where goal.organization_id = app_private.current_organization_id()
  and app_private.is_member(app_private.current_organization_id())
  and goal.visibility = 'students'
  and goal.status <> 'archived'
group by goal.id;

revoke all on public.transparency_goal_progress from anon, authenticated;
grant select on public.transparency_goal_progress to authenticated;

-- The audit trigger on goal_contributions records who removed what.
create or replace function public.remove_goal_contribution(
  p_organization_id text,
  p_contribution_id uuid
)
returns void
language plpgsql
security definer
set search_path = public, app_private, pg_catalog
as $$
begin
  if p_organization_id is distinct from app_private.current_organization_id()
    or not app_private.has_role(p_organization_id, array['admin', 'supervisor']::public.app_role[]) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  perform set_config('app.audit_reason', 'Zielbeitrag entfernt', true);
  delete from public.goal_contributions
  where id = p_contribution_id
    and organization_id = p_organization_id;
  if not found then
    raise exception 'CONTRIBUTION_NOT_FOUND' using errcode = '23503';
  end if;
end;
$$;

revoke all on function public.remove_goal_contribution(text, uuid) from public, anon;
grant execute on function public.remove_goal_contribution(text, uuid) to authenticated;

commit;

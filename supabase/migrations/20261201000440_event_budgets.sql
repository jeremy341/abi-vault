-- A single event per committee. These references never create payments or change the ledger.
begin;
create table public.event_budgets (
  organization_id text primary key references public.committees(organization_id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 100)
);
create table public.event_budget_lines (
  id uuid primary key default gen_random_uuid(),
  organization_id text not null references public.event_budgets(organization_id) on delete cascade,
  label text not null check (length(btrim(label)) between 1 and 80),
  planned_minor bigint not null check (planned_minor between 0 and 99999999999),
  committed_minor bigint not null check (committed_minor between 0 and 99999999999),
  unique (organization_id, id)
);
create unique index event_budget_lines_name on public.event_budget_lines (organization_id, lower(btrim(label)));
create table public.event_budget_links (
  transaction_id uuid primary key references public.transactions(id) on delete restrict,
  organization_id text not null,
  line_id uuid not null,
  foreign key (organization_id, line_id) references public.event_budget_lines(organization_id, id) on delete cascade
);
create index event_budget_links_line on public.event_budget_links(organization_id, line_id);
create function app_private.may_manage_event_budget(org text) returns boolean language sql stable security invoker
set search_path = '' as $$
  select org = app_private.current_organization_id()
    and app_private.has_role(org, array['admin','supervisor']::public.app_role[]);
$$;
revoke all on function app_private.may_manage_event_budget(text) from public, anon;
grant execute on function app_private.may_manage_event_budget(text) to authenticated, service_role;
alter table public.event_budgets enable row level security;
alter table public.event_budget_lines enable row level security;
alter table public.event_budget_links enable row level security;
create policy manage_event on public.event_budgets to authenticated
  using (app_private.may_manage_event_budget(organization_id)) with check (app_private.may_manage_event_budget(organization_id));
create policy manage_event_lines on public.event_budget_lines to authenticated
  using (app_private.may_manage_event_budget(organization_id)) with check (app_private.may_manage_event_budget(organization_id));
create policy read_event_links on public.event_budget_links for select to authenticated using (app_private.may_manage_event_budget(organization_id));
create policy remove_event_links on public.event_budget_links for delete to authenticated using (app_private.may_manage_event_budget(organization_id));
create policy add_event_links on public.event_budget_links for insert to authenticated with check (
  app_private.may_manage_event_budget(organization_id) and exists (
    select 1 from public.transactions t where t.organization_id = event_budget_links.organization_id
    and t.id = event_budget_links.transaction_id and t.type = 'expense' and t.status = 'posted'
    and t.deleted_at is null and t.superseded_at is null and t.correction_role is distinct from 'reversal'
  )
);
revoke all on public.event_budgets, public.event_budget_lines, public.event_budget_links from public, anon, authenticated;
grant select, insert, update(title) on public.event_budgets to authenticated;
grant select, insert, update(label, planned_minor, committed_minor) on public.event_budget_lines to authenticated;
grant select, insert, delete on public.event_budget_links to authenticated;
grant all on public.event_budgets, public.event_budget_lines, public.event_budget_links to service_role;
create trigger event_budgets_audit after insert or update on public.event_budgets for each row execute function app_private.write_audit_log();
create trigger event_budget_lines_audit after insert or update on public.event_budget_lines for each row execute function app_private.write_audit_log();
create trigger event_budget_links_audit after insert or delete on public.event_budget_links for each row execute function app_private.write_audit_log();

-- Aggregate before the REST row limit. All amounts use exact cent strings across JSON.
create function public.event_budget_snapshot(p_org text) returns jsonb language sql stable security invoker set search_path = '' as $$
  with links as (
    select l.line_id, t.id, t.title, t.booked_at, t.amount_minor,
      (t.type = 'expense' and t.status = 'posted' and t.deleted_at is null and t.superseded_at is null
       and t.correction_role is distinct from 'reversal') as counts
    from public.event_budget_links l join public.transactions t on t.id = l.transaction_id and t.organization_id = l.organization_id
    where l.organization_id = p_org
  )
  select jsonb_build_object('title', b.title, 'lines', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', c.id, 'label', c.label, 'planned', c.planned_minor::text, 'committed', c.committed_minor::text,
      'actual', (select coalesce(sum(amount_minor) filter (where counts),0)::text from links where line_id = c.id),
      'bookings', coalesce((select jsonb_agg(jsonb_build_object(
        'id', id, 'title', title, 'date', booked_at, 'amount', amount_minor::text, 'counts', counts
      ) order by booked_at desc, id) from links where line_id = c.id), '[]'::jsonb)
    ) order by c.label, c.id) from public.event_budget_lines c where c.organization_id = b.organization_id
  ), '[]'::jsonb))
  from public.event_budgets b where b.organization_id = p_org and app_private.may_manage_event_budget(p_org);
$$;
create function public.event_budget_expense_options(p_org text, p_search text) returns table (
  id uuid, title text, date date, amount text
) language sql stable security invoker set search_path = '' as $$
  select t.id, t.title, t.booked_at, t.amount_minor::text from public.transactions t
  where app_private.may_manage_event_budget(p_org) and t.organization_id = p_org and t.type = 'expense' and t.status = 'posted'
    and t.deleted_at is null and t.superseded_at is null and t.correction_role is distinct from 'reversal'
    and strpos(lower(t.title),lower(left(coalesce(p_search,''),100))) > 0
    and not exists (select 1 from public.event_budget_links l where l.transaction_id = t.id)
  order by t.booked_at desc, t.id limit 50;
$$;
revoke all on function public.event_budget_snapshot(text), public.event_budget_expense_options(text,text) from public, anon;
grant execute on function public.event_budget_snapshot(text), public.event_budget_expense_options(text,text) to authenticated, service_role;
commit;

set search_path = extensions, public, app_private;
begin;

select plan(14);

set local role postgres;
insert into public.committees (organization_id, name, timezone)
values
  ('org_period_window_test', 'Period window test', 'Europe/Berlin'),
  ('org_period_zone_test', 'Other timezone', 'America/New_York'),
  ('org_invalid_zone_test', 'Fallback timezone', 'Not/A_Timezone');

insert into public.profiles (clerk_user_id, display_name)
values ('user_period_admin_test', 'Period Admin'), ('user_period_supervisor_test', 'Period Supervisor');
insert into public.committee_memberships (organization_id, clerk_user_id, role)
values
  ('org_period_window_test', 'user_period_admin_test', 'admin'),
  ('org_period_window_test', 'user_period_supervisor_test', 'supervisor');

-- Relative month rows keep this suite repeatable regardless of run date.
with period_values(id, day) as (
  values
    ('00000000-0000-4000-8000-000000000101'::uuid, (statement_timestamp() at time zone 'Europe/Berlin') - interval '1 month'),
    ('00000000-0000-4000-8000-000000000102'::uuid, (statement_timestamp() at time zone 'Europe/Berlin')),
    ('00000000-0000-4000-8000-000000000103'::uuid, (statement_timestamp() at time zone 'Europe/Berlin') + interval '1 month')
)
insert into public.accounting_periods (id, organization_id, year, month)
select id, 'org_period_window_test', extract(year from day)::smallint, extract(month from day)::smallint
from period_values;

select is(
  app_private.accounting_month_ends_at('org_period_window_test', 2026, 12),
  '2026-12-31 23:00:00+00'::timestamptz,
  'Berlin closes December at local January 1 midnight even though UTC is still December'
);
select is(
  app_private.accounting_month_ends_at('org_period_window_test', 2027, 3),
  '2027-03-31 22:00:00+00'::timestamptz,
  'Berlin cutoff uses the DST offset on the following month boundary'
);
select is(
  app_private.accounting_month_ends_at('org_period_zone_test', 2026, 12),
  '2027-01-01 05:00:00+00'::timestamptz,
  'the stored committee timezone controls its cutoff'
);
select is(
  app_private.accounting_month_ends_at('org_invalid_zone_test', 2026, 12),
  '2026-12-31 23:00:00+00'::timestamptz,
  'invalid legacy timezone metadata falls back to Berlin'
);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"user_period_admin_test","org_id":"org_period_window_test","role":"authenticated"}', true);

select results_eq(
  $$ select month_ended from public.list_accounting_periods_with_close_window('org_period_window_test') $$,
  $$ values (false), (false), (true) $$,
  'list reports future, current and previous months in reverse chronological order'
);
select ok(
  public.period_close_check('org_period_window_test', '00000000-0000-4000-8000-000000000102') @>
    '{"monthEnded":false,"canLock":false,"pendingReceipts":{"count":0}}'::jsonb,
  'admins can run the open-items check before month-end, but a clean checklist is not yet ready'
);
select is(
  (
    public.period_close_check('org_period_window_test', '00000000-0000-4000-8000-000000000102') ->> 'closesAt'
  )::timestamptz,
  (
    select closes_at from public.list_accounting_periods_with_close_window('org_period_window_test')
    where id = '00000000-0000-4000-8000-000000000102'
  ),
  'the list and close check use the same cutoff'
);
select throws_ok(
  $$ select public.lock_accounting_period('org_period_window_test', '00000000-0000-4000-8000-000000000102', 'Geprüft', false) $$,
  '55000', 'PERIOD_NOT_ENDED', 'normal close is refused during the current month'
);
select throws_ok(
  $$ select public.lock_accounting_period('org_period_window_test', '00000000-0000-4000-8000-000000000102', 'Offene Punkte geprüft', true) $$,
  '55000', 'PERIOD_NOT_ENDED', 'forced close cannot bypass the time rule'
);
select throws_ok(
  $$ select public.lock_accounting_period('org_period_window_test', '00000000-0000-4000-8000-000000000103', 'Geprüft', false) $$,
  '55000', 'PERIOD_NOT_ENDED', 'future month cannot be closed'
);
select lives_ok(
  $$ select public.lock_accounting_period('org_period_window_test', '00000000-0000-4000-8000-000000000101', 'Geprüft', false) $$,
  'the earlier month can still be closed'
);
select lives_ok(
  $$ select public.unlock_accounting_period('org_period_window_test', '00000000-0000-4000-8000-000000000101', 'Berechtigte Korrektur') $$,
  'reopening previously locked periods stays available'
);
select throws_ok(
  $$ select public.list_accounting_periods_with_close_window('org_period_zone_test') $$,
  '42501', 'FORBIDDEN', 'the close-window list remains committee-scoped'
);
select set_config('request.jwt.claims', '{"sub":"user_period_supervisor_test","org_id":"org_period_window_test","role":"authenticated"}', true);
select throws_ok(
  $$ select public.lock_accounting_period('org_period_window_test', '00000000-0000-4000-8000-000000000101', 'Geprüft', false) $$,
  '42501', 'FORBIDDEN', 'supervisors still cannot close a period'
);

select * from finish();
rollback;

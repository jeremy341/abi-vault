-- RLS proof for class contributions. Fixtures and changes roll back at the end.
-- Run with: docker exec -i supabase_db_abi-vault psql -U postgres -v ON_ERROR_STOP=1 < supabase/tests/contributions_rls.sql
\set ON_ERROR_STOP on

begin;

create temp table contribution_rls_assertions (
  label text not null,
  passed boolean not null
);

create function pg_temp.assert_contribution(passed boolean, label text)
returns void
language plpgsql
security invoker
as $$
begin
  insert into pg_temp.contribution_rls_assertions (label, passed)
  values (label, coalesce(passed, false));
  raise notice '%: %', case when coalesce(passed, false) then 'PASS' else 'FAIL' end, label;
end;
$$;

create function pg_temp.assert_contribution_count(query text, expected bigint, label text)
returns void
language plpgsql
security invoker
as $$
declare
  actual bigint;
begin
  execute format('select count(*) from (%s) as visible_rows', query) into actual;
  perform pg_temp.assert_contribution(
    actual = expected,
    format('%s (expected %s row(s), observed %s)', label, expected, actual)
  );
end;
$$;

create function pg_temp.assert_contribution_rows(statement text, expected bigint, label text)
returns void
language plpgsql
security invoker
as $$
declare
  actual bigint;
begin
  begin
    execute statement;
    get diagnostics actual = row_count;
    perform pg_temp.assert_contribution(
      actual = expected,
      format('%s (expected %s row(s), observed %s)', label, expected, actual)
    );
  exception when insufficient_privilege then
    perform pg_temp.assert_contribution(
      expected = 0,
      format('%s (statement denied with SQLSTATE 42501)', label)
    );
  end;
end;
$$;

create function pg_temp.assert_contribution_sqlstate(statement text, expected_state text, label text)
returns void
language plpgsql
security invoker
as $$
declare
  actual_state text;
begin
  begin
    execute statement;
    perform pg_temp.assert_contribution(
      false,
      format('%s (statement succeeded; expected SQLSTATE %s)', label, expected_state)
    );
  exception when others then
    get stacked diagnostics actual_state = returned_sqlstate;
    perform pg_temp.assert_contribution(
      actual_state = expected_state,
      format('%s (expected SQLSTATE %s, observed %s)', label, expected_state, actual_state)
    );
  end;
end;
$$;

grant insert on pg_temp.contribution_rls_assertions to authenticated;
grant execute on function pg_temp.assert_contribution(boolean, text) to authenticated;
grant execute on function pg_temp.assert_contribution_count(text, bigint, text) to authenticated;
grant execute on function pg_temp.assert_contribution_rows(text, bigint, text) to authenticated;
grant execute on function pg_temp.assert_contribution_sqlstate(text, text, text) to authenticated;

set local role postgres;

insert into public.profiles (clerk_user_id, display_name, email) values
  ('user_zzf6_admin', 'ZZF6 Leitung', 'zzf6-admin@example.test'),
  ('user_zzf6_supervisor', 'ZZF6 Aufsicht', 'zzf6-supervisor@example.test'),
  ('user_zzf6_student_a', 'ZZF6 Person A', 'zzf6-student-a@example.test'),
  ('user_zzf6_student_b', 'ZZF6 Person B', 'zzf6-student-b@example.test'),
  ('user_zzf6_other_class', 'ZZF6 Andere Klasse', 'zzf6-other@example.test');

insert into public.committees (organization_id, name) values
  ('org_zzf6_contributions_a', 'ZZF6 Beitragsklasse A'),
  ('org_zzf6_contributions_b', 'ZZF6 Beitragsklasse B');

insert into public.committee_memberships (organization_id, clerk_user_id, role, status) values
  ('org_zzf6_contributions_a', 'user_zzf6_admin', 'admin', 'active'),
  ('org_zzf6_contributions_a', 'user_zzf6_supervisor', 'supervisor', 'active'),
  ('org_zzf6_contributions_a', 'user_zzf6_student_a', 'student', 'active'),
  ('org_zzf6_contributions_a', 'user_zzf6_student_b', 'student', 'active'),
  ('org_zzf6_contributions_b', 'user_zzf6_other_class', 'student', 'active');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"user_zzf6_admin","org_id":"org_zzf6_contributions_a","role":"authenticated"}', true);

select public.create_contribution_plan(
  'org_zzf6_contributions_a', 'ZZF6 Klassenbeitrag', 'ZZF6 Zahlung an die Klassenkasse.', 10000, '2026-12-10', true
) as plan_id \gset
select public.create_contribution_plan(
  'org_zzf6_contributions_a', 'ZZF6 Archivplan', null, 5000, '2026-12-20', false
) as archived_plan_id \gset
select public.archive_contribution_plan('org_zzf6_contributions_a', :'archived_plan_id');

select id as student_due_id from public.contribution_dues
where organization_id = 'org_zzf6_contributions_a' and plan_id = :'plan_id' and clerk_user_id = 'user_zzf6_student_a' \gset
select id as student_b_due_id from public.contribution_dues
where organization_id = 'org_zzf6_contributions_a' and plan_id = :'plan_id' and clerk_user_id = 'user_zzf6_student_b' \gset

select public.record_contribution_payment(
  'org_zzf6_contributions_a', :'student_due_id', 2500, '2026-11-26', 'cash', 'ZZF6 erste Teilzahlung', 'zzf6-payment-one'
) as payment_one_id \gset
select public.record_contribution_payment(
  'org_zzf6_contributions_a', :'student_due_id', 2500, '2026-11-26', 'cash', 'ZZF6 erste Teilzahlung', 'zzf6-payment-one'
) as duplicate_payment_one_id \gset
select pg_temp.assert_contribution(
  :'payment_one_id' = :'duplicate_payment_one_id',
  'the idempotency key returns the original payment'
);
select pg_temp.assert_contribution_sqlstate(
  format('select public.record_contribution_payment(%L, %L, 100, %L, NULL, %L, %L)',
    'org_zzf6_contributions_a', :'student_due_id', '2026-11-27', 'ZZF6 fehlende Zahlungsart', 'zzf6-payment-null-method'),
  'P0001',
  'a missing payment method is rejected as invalid payment data'
);

set local role postgres;
update public.profiles set display_name = '' where clerk_user_id = 'user_zzf6_student_a';
set local role authenticated;
select pg_temp.assert_contribution(
  (select person_name = 'Unbekannt' and position('@' in person_name) = 0
   from public.contribution_status('org_zzf6_contributions_a') where clerk_user_id = 'user_zzf6_student_a'),
  'the overdue-name source never falls back to an email address'
);
set local role postgres;
update public.profiles set display_name = 'ZZF6 Person A' where clerk_user_id = 'user_zzf6_student_a';
set local role authenticated;

select public.record_contribution_payment(
  'org_zzf6_contributions_a', :'student_due_id', 1500, '2026-11-27', 'transfer', 'ZZF6 zweite Teilzahlung', 'zzf6-payment-two'
) as payment_two_id \gset
select pg_temp.assert_contribution(
  (select status = 'teilweise' and paid_amount_minor = 4000 and open_amount_minor = 6000
   from public.contribution_status('org_zzf6_contributions_a') where due_id = :'student_due_id'),
  'partial payments are summed and the open amount is correct'
);
select pg_temp.assert_contribution_sqlstate(
  format('select public.record_contribution_payment(%L, %L, 2501, %L, %L, %L, %L)',
    'org_zzf6_contributions_a', :'student_due_id', '2026-11-27', 'cash', 'ZZF6 anderer Betrag', 'zzf6-payment-one'),
  'P0001',
  'an idempotency key cannot be reused with different payment data'
);
select pg_temp.assert_contribution_sqlstate(
  format('select public.record_contribution_payment(%L, %L, 8000, %L, %L, %L, %L)',
    'org_zzf6_contributions_a', :'student_due_id', '2026-11-27', 'cash', 'ZZF6 zu viel', 'zzf6-overpayment'),
  'P0001',
  'an overpayment is refused'
);

select public.void_contribution_payment('org_zzf6_contributions_a', :'payment_two_id', 'ZZF6 doppelt erfasst') as voided_payment \gset
select pg_temp.assert_contribution(
  (select status = 'teilweise' and paid_amount_minor = 2500 and open_amount_minor = 7500
   from public.contribution_status('org_zzf6_contributions_a') where due_id = :'student_due_id'),
  'voiding a payment restores the open amount'
);
select public.waive_contribution_due('org_zzf6_contributions_a', :'student_b_due_id', 'ZZF6 Härtefall') as waived_due \gset
select pg_temp.assert_contribution(
  (select status = 'erlassen' and due_amount_minor = 0 and open_amount_minor = 0
   from public.contribution_status('org_zzf6_contributions_a') where due_id = :'student_b_due_id'),
  'a waived due is shown as waived with no open amount'
);

select pg_temp.assert_contribution_count(
  format('select id from public.contribution_dues where organization_id = %L and plan_id = %L', 'org_zzf6_contributions_a', :'plan_id'),
  4,
  'include_all creates dues for active students, supervisors, and admins'
);
select pg_temp.assert_contribution_count(
  format('select due_id from public.contribution_status(%L)', 'org_zzf6_contributions_a'),
  4,
  'committee status query sees every active plan due'
);
select pg_temp.assert_contribution_count(
  format('select id from public.contribution_plans where id = %L and archived_at is null', :'archived_plan_id'),
  0,
  'archived plans are hidden from committee reads'
);
select pg_temp.assert_contribution_count(
  format('select due_id from public.contribution_status(%L) where plan_id = %L', 'org_zzf6_contributions_a', :'archived_plan_id'),
  0,
  'archived plan dues are hidden from status reads'
);
select pg_temp.assert_contribution_rows(
  format('update public.contribution_payments set note = %L where id = %L', 'ZZF6 unzulässige Änderung', :'payment_one_id'),
  0,
  'payments cannot be updated directly'
);
select pg_temp.assert_contribution_rows(
  format('delete from public.contribution_payments where id = %L', :'payment_one_id'),
  0,
  'payments cannot be deleted directly'
);

select set_config('request.jwt.claims', '{"sub":"user_zzf6_supervisor","org_id":"org_zzf6_contributions_a","role":"authenticated"}', true);
select pg_temp.assert_contribution_count(
  format('select due_id from public.contribution_status(%L)', 'org_zzf6_contributions_a'),
  4,
  'supervisor can see all dues'
);

select set_config('request.jwt.claims', '{"sub":"user_zzf6_student_a","org_id":"org_zzf6_contributions_a","role":"authenticated"}', true);
select pg_temp.assert_contribution_count(
  format('select id from public.contribution_plans where organization_id = %L and archived_at is null', 'org_zzf6_contributions_a'),
  1,
  'student can read active plan details'
);
select pg_temp.assert_contribution_count(
  format('select id from public.contribution_dues where organization_id = %L', 'org_zzf6_contributions_a'),
  1,
  'student sees only their own due'
);
select pg_temp.assert_contribution_count(
  format('select id from public.contribution_payments where organization_id = %L', 'org_zzf6_contributions_a'),
  2,
  'student sees only their own payment history'
);
select pg_temp.assert_contribution_sqlstate(
  format('select public.record_contribution_payment(%L, %L, 100, %L, %L, %L, %L)',
    'org_zzf6_contributions_a', :'student_due_id', '2026-11-27', 'cash', 'ZZF6 unberechtigt', 'zzf6-forbidden'),
  '42501',
  'student cannot record a payment'
);
select pg_temp.assert_contribution_sqlstate(
  format('select public.void_contribution_payment(%L, %L, %L)', 'org_zzf6_contributions_a', :'payment_one_id', 'ZZF6 unberechtigt'),
  '42501',
  'student cannot void a payment'
);
select pg_temp.assert_contribution_sqlstate(
  format('select public.waive_contribution_due(%L, %L, %L)', 'org_zzf6_contributions_a', :'student_due_id', 'ZZF6 unberechtigt'),
  '42501',
  'student cannot waive a due'
);

select set_config('request.jwt.claims', '{"sub":"user_zzf6_other_class","org_id":"org_zzf6_contributions_b","role":"authenticated"}', true);
select pg_temp.assert_contribution_count(
  format('select id from public.contribution_plans where organization_id = %L', 'org_zzf6_contributions_a'),
  0,
  'another class cannot see the first class plans'
);
select pg_temp.assert_contribution_count(
  format('select id from public.contribution_dues where organization_id = %L', 'org_zzf6_contributions_a'),
  0,
  'another class cannot see the first class dues'
);
select pg_temp.assert_contribution_count(
  format('select id from public.contribution_payments where organization_id = %L', 'org_zzf6_contributions_a'),
  0,
  'another class cannot see the first class payments'
);

set local role postgres;
select exists (
  select 1 from pg_temp.contribution_rls_assertions where not passed
) as contribution_rls_failed \gset

\if :contribution_rls_failed
  \echo 'Contribution RLS assertions failed; rolling back ZZF6 fixtures.'
  rollback;
  do $$ begin raise exception 'Contribution RLS assertion failures are listed above'; end $$;
\endif

rollback;

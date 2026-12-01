-- Regression checks run against fake data in a disposable local Supabase-compatible database.
\set ON_ERROR_STOP on
begin;

create function pg_temp.check_reimbursement(passed boolean, label text)
returns void language plpgsql as $$
begin
  if not coalesce(passed, false) then raise exception 'FAIL: %', label; end if;
  raise notice 'PASS: %', label;
end;
$$;

create function pg_temp.expect_reimbursement_denial(statement text, label text)
returns void language plpgsql as $$
begin
  execute statement;
  raise exception 'FAIL: %', label;
exception when insufficient_privilege then
  raise notice 'PASS: %', label;
end;
$$;

set local role postgres;
insert into public.profiles (clerk_user_id, display_name, email) values
  ('user_test_reimburse_admin', 'Demo Admin', 'admin@example.test'),
  ('user_test_reimburse_admin2', 'Demo Admin Two', 'admin2@example.test'),
  ('user_test_reimburse_owner', 'Demo Owner', 'owner@example.test'),
  ('user_test_reimburse_other', 'Demo Other', 'other@example.test'),
  ('user_test_reimburse_supervisor', 'Demo Supervisor', 'supervisor@example.test');

insert into public.committees (organization_id, name) values
  ('org_test_reimburse_a', 'Reimbursement Test A'),
  ('org_test_reimburse_b', 'Reimbursement Test B');

insert into public.committee_memberships (organization_id, clerk_user_id, role, status) values
  ('org_test_reimburse_a', 'user_test_reimburse_admin', 'admin', 'active'),
  ('org_test_reimburse_a', 'user_test_reimburse_admin2', 'admin', 'active'),
  ('org_test_reimburse_a', 'user_test_reimburse_owner', 'student', 'active'),
  ('org_test_reimburse_a', 'user_test_reimburse_other', 'student', 'active'),
  ('org_test_reimburse_a', 'user_test_reimburse_supervisor', 'supervisor', 'active'),
  ('org_test_reimburse_b', 'user_test_reimburse_admin', 'admin', 'active');

insert into storage.objects (bucket_id, name, metadata) values
  ('reimbursement-receipts', 'org_test_reimburse_a/4f4239da-d767-408f-8416-8ec787cb877f.pdf',
    '{"size": 28, "mimetype": "application/pdf"}'::jsonb);
select pg_temp.check_reimbursement((select not public and file_size_limit = 4194304
  from storage.buckets where id = 'reimbursement-receipts'), 'receipt bucket is private and size-capped');

set local role anon;
select pg_temp.expect_reimbursement_denial(
  $$select * from public.list_reimbursements('org_test_reimburse_a')$$, 'anonymous caller cannot list requests');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"user_test_reimburse_owner","org_id":"org_test_reimburse_a","role":"authenticated"}', true);
select public.submit_reimbursement('org_test_reimburse_a', '4f4239da-d767-408f-8416-8ec787cb877f',
  1299, 'Fiktives Material für die Feier', 'DE86000000000000001234', 'Test-Beleg.pdf', 'application/pdf', 28);
select pg_temp.check_reimbursement((select count(*) = 1 from public.list_reimbursements('org_test_reimburse_a')), 'student can submit and list their own request');
select pg_temp.check_reimbursement((select amount_cents = 1299 and iban_last_four = '1234' and status = 'pending'
  and not (to_jsonb(r) ? 'iban') from public.list_reimbursements('org_test_reimburse_a') r), 'member API has only masked IBAN components and integer cents');
select pg_temp.check_reimbursement((select count(*) = 0 from public.get_reimbursement_for_review(
  'org_test_reimburse_a', '4f4239da-d767-408f-8416-8ec787cb877f')), 'owner cannot read raw IBAN through admin details');
select pg_temp.expect_reimbursement_denial(
  $$select * from app_private.reimbursement_payment_details$$, 'normal roles have no direct raw IBAN table access');
select pg_temp.expect_reimbursement_denial(
  $$select public.complete_reimbursement('org_test_reimburse_a', '4f4239da-d767-408f-8416-8ec787cb877f')$$,
  'owner cannot complete the request');
select pg_temp.check_reimbursement((select count(*) = 0 from storage.objects where bucket_id = 'reimbursement-receipts'),
  'owner cannot bypass the application receipt session check with Storage');

select set_config('request.jwt.claims', '{"sub":"user_test_reimburse_other","org_id":"org_test_reimburse_a","role":"authenticated"}', true);
select pg_temp.check_reimbursement((select count(*) = 0 from public.list_reimbursements(
  'org_test_reimburse_a', '4f4239da-d767-408f-8416-8ec787cb877f')), 'another student sees neither details nor receipt metadata');

select set_config('request.jwt.claims', '{"sub":"user_test_reimburse_supervisor","org_id":"org_test_reimburse_a","role":"authenticated"}', true);
select pg_temp.check_reimbursement((select count(*) = 0 from public.get_reimbursement_for_review(
  'org_test_reimburse_a', '4f4239da-d767-408f-8416-8ec787cb877f')), 'supervisor is not reimbursement admin');
select pg_temp.check_reimbursement((select count(*) = 0 from public.list_reimbursements('org_test_reimburse_a')),
  'supervisors cannot list requests from other people');

select set_config('request.jwt.claims', '{"sub":"user_test_reimburse_admin","org_id":"org_test_reimburse_b","role":"authenticated"}', true);
select pg_temp.check_reimbursement((select count(*) = 0 from public.list_reimbursements('org_test_reimburse_a')),
  'even a member of both organizations is bound to the active organization');
select pg_temp.check_reimbursement((select count(*) = 0 from public.get_reimbursement_for_review(
  'org_test_reimburse_a', '4f4239da-d767-408f-8416-8ec787cb877f')), 'other active organization cannot review the request');
select pg_temp.expect_reimbursement_denial(
  $$select public.complete_reimbursement('org_test_reimburse_a', '4f4239da-d767-408f-8416-8ec787cb877f')$$,
  'other active organization cannot complete the request');

select set_config('request.jwt.claims', '{"sub":"user_test_reimburse_admin","org_id":"org_test_reimburse_a","role":"authenticated"}', true);
select pg_temp.check_reimbursement((select count(*) = 1 from public.list_reimbursements('org_test_reimburse_a')),
  'admin sees all requests in the active organization');
select pg_temp.check_reimbursement((select iban = 'DE86000000000000001234' and not is_own
  from public.get_reimbursement_for_review('org_test_reimburse_a', '4f4239da-d767-408f-8416-8ec787cb877f')),
  'admin review can read a pending IBAN');
select pg_temp.check_reimbursement(
  public.complete_reimbursement('org_test_reimburse_a', '4f4239da-d767-408f-8416-8ec787cb877f'),
  'admin can record external payment');
select set_config('request.jwt.claims', '{"sub":"user_test_reimburse_admin2","org_id":"org_test_reimburse_a","role":"authenticated"}', true);
select pg_temp.check_reimbursement(
  public.complete_reimbursement('org_test_reimburse_a', '4f4239da-d767-408f-8416-8ec787cb877f'),
  'repeated completion is idempotent');
select pg_temp.check_reimbursement((select iban is null and iban_last_four = '1234' and status = 'completed' and completed_at is not null
  from public.get_reimbursement_for_review('org_test_reimburse_a', '4f4239da-d767-408f-8416-8ec787cb877f')),
  'completion purges full IBAN but preserves masked status');
select set_config('request.jwt.claims', '{"sub":"user_test_reimburse_owner","org_id":"org_test_reimburse_a","role":"authenticated"}', true);
select pg_temp.check_reimbursement((select status = 'completed' from public.list_reimbursements('org_test_reimburse_a')),
  'request owner can track paid status');

set local role postgres;
select pg_temp.check_reimbursement((select completed_by = 'user_test_reimburse_admin' from app_private.reimbursement_requests
  where id = '4f4239da-d767-408f-8416-8ec787cb877f'), 'completion preserves original admin attribution');
insert into public.member_restrictions (organization_id, clerk_user_id, kind, reason, created_by)
  values ('org_test_reimburse_a', 'user_test_reimburse_owner', 'banned', 'Test only', 'user_test_reimburse_admin');
set local role authenticated;
select pg_temp.check_reimbursement((select count(*) = 0 from public.list_reimbursements('org_test_reimburse_a')),
  'restricted member cannot read even their own request');
rollback;

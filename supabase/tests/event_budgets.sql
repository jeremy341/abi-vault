-- Fake local fixtures, never against a live organization.
begin;
create function pg_temp.budget_check(value boolean, label text) returns void language plpgsql as $$
begin if not coalesce(value,false) then raise exception 'FAIL: %',label; end if; end $$;
create function pg_temp.budget_reject(q text, expected text, label text) returns void language plpgsql as $$
declare code text;
begin
  begin execute q; exception when others then get stacked diagnostics code = returned_sqlstate; end;
  perform pg_temp.budget_check(code = expected, label || coalesce(': ' || code, ': unexpectedly succeeded'));
end $$;
insert into public.committees (organization_id,name) values ('org_budget_a','A'),('org_budget_b','B');
insert into public.profiles (clerk_user_id,display_name) values ('user_budget_admin','A'),('user_budget_supervisor','B'),('user_budget_student','C');
insert into public.committee_memberships (organization_id,clerk_user_id,role) values
 ('org_budget_a','user_budget_admin','admin'), ('org_budget_b','user_budget_admin','admin'),
 ('org_budget_a','user_budget_supervisor','supervisor'), ('org_budget_a','user_budget_student','student');
insert into public.categories (id,organization_id,name,kind) values ('10000000-0000-4000-8000-000000000001','org_budget_a','Fixture','expense');
insert into public.wallets (id,organization_id,name,type,created_by) values ('10000000-0000-4000-8000-000000000002','org_budget_a','Fixture','cash','user_budget_admin');
insert into public.accounting_periods (id,organization_id,year,month) values ('10000000-0000-4000-8000-000000000003','org_budget_a',2026,1);
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"user_budget_admin","org_id":"org_budget_a"}',true);
insert into public.event_budgets values ('org_budget_a','Abiball');
insert into public.event_budget_lines (id,organization_id,label,planned_minor,committed_minor)
 values ('10000000-0000-4000-8000-000000000004','org_budget_a','Band',35000,25000);
select public.create_manual_transaction('org_budget_a',12501,'expense','Gage',null,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002',null,
 '10000000-0000-4000-8000-000000000003','2026-01-03','test-budget-first');
select pg_temp.budget_check((select count(*)=1 from public.event_budget_expense_options('org_budget_a','GAge')), 'find real posted expense by case-insensitive title');
insert into public.event_budget_links select id,'org_budget_a','10000000-0000-4000-8000-000000000004'
 from public.event_budget_expense_options('org_budget_a','Gage');
select pg_temp.budget_check((select count(*)=0 from public.event_budget_expense_options('org_budget_a','')), 'linked expense no longer offered');
select pg_temp.budget_check(public.event_budget_snapshot('org_budget_a') #>> '{lines,0,actual}'='12501', 'actual is exact cents');
select pg_temp.budget_check(public.event_budget_snapshot('org_budget_a') #>> '{lines,0,committed}'='25000', 'commitments and actual do not add to each other');
select pg_temp.budget_reject($q$insert into public.event_budget_links select * from public.event_budget_links$q$,'23505','cannot charge the same booking twice');
select public.correct_manual_transaction('org_budget_a',(select transaction_id from public.event_budget_links),19500,'expense','Gage korrigiert',null,
 '10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002',null,'Fiktive Korrektur','test-budget-correction');
select pg_temp.budget_check(public.event_budget_snapshot('org_budget_a') #>> '{lines,0,actual}'='0','superseded booking stops counting');
select pg_temp.budget_check((select count(*)=1 from public.event_budget_expense_options('org_budget_a','')),'only replacement eligible, no reversal or superseded original');
insert into public.event_budget_links select id,'org_budget_a','10000000-0000-4000-8000-000000000004' from public.event_budget_expense_options('org_budget_a','');
select pg_temp.budget_check(public.event_budget_snapshot('org_budget_a') #>> '{lines,0,actual}'='19500','replacement counts only after assignment');
select public.archive_transaction('org_budget_a',(select id from public.transactions where title='Gage korrigiert'),'Test','test-budget-archive');
select pg_temp.budget_check(public.event_budget_snapshot('org_budget_a') #>> '{lines,0,actual}'='0','archived expense no longer counts');
select set_config('request.jwt.claims','{"sub":"user_budget_supervisor","org_id":"org_budget_a"}',true);
update public.event_budget_lines set planned_minor=40000;
select pg_temp.budget_check(public.event_budget_snapshot('org_budget_a') #>> '{lines,0,planned}'='40000','supervisor can update the plan');
delete from public.event_budget_links;
select pg_temp.budget_check((select count(*)=0 from public.event_budget_links) and (select count(*) from public.transactions)>0,'unlink changes references only');
select pg_temp.budget_reject($q$insert into public.event_budget_links select id,'org_budget_a','10000000-0000-4000-8000-000000000004'
 from public.transactions where title='Gage korrigiert'$q$,'42501','cannot link archived expense directly');
select public.create_manual_transaction('org_budget_a',555,'expense','Unassigned visible to staff',null,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002',null,
 '10000000-0000-4000-8000-000000000003','2026-01-03','test-budget-unassigned');
select pg_temp.budget_check((select count(*)=1 from public.event_budget_expense_options('org_budget_a','')),'staff have a real unassigned candidate for permission checks');
select set_config('request.jwt.claims','{"sub":"user_budget_student","org_id":"org_budget_a"}',true);
select pg_temp.budget_check(public.event_budget_snapshot('org_budget_a') is null and not exists(select 1 from public.event_budget_lines),'student cannot read private plan');
select pg_temp.budget_check(not exists(select 1 from public.event_budget_expense_options('org_budget_a','')),'student cannot read private booking candidates');
select pg_temp.budget_reject($q$insert into public.event_budget_lines(organization_id,label,planned_minor,committed_minor) values ('org_budget_a','Private',1,1)$q$,'42501','student cannot edit');
select set_config('request.jwt.claims','{"sub":"user_budget_admin","org_id":"org_budget_b"}',true);
select pg_temp.budget_check(public.event_budget_snapshot('org_budget_a') is null,'dual-org admin cannot cross active scope');
select pg_temp.budget_reject($q$insert into public.event_budget_lines(organization_id,label,planned_minor,committed_minor) values ('org_budget_a','Private',1,1)$q$,'42501','active org binds writes');
select pg_temp.budget_check(not exists(select 1 from public.event_budget_expense_options('org_budget_a','')), 'dual-org admin cannot search private titles across active scope');
set local role postgres;
insert into public.member_restrictions (organization_id,clerk_user_id,kind,reason,created_by)
 values ('org_budget_a','user_budget_supervisor','banned','Test only','user_budget_admin');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"user_budget_supervisor","org_id":"org_budget_a"}',true);
select pg_temp.budget_check(public.event_budget_snapshot('org_budget_a') is null and not exists(select 1 from public.event_budget_expense_options('org_budget_a','')), 'restricted committee member loses plan and private options');
set local role anon;
select pg_temp.budget_reject($q$select public.event_budget_snapshot('org_budget_a')$q$,'42501','anonymous cannot call snapshot');
rollback;

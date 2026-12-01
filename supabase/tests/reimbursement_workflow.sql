-- Only synthetic fixtures; all changes roll back. Requires the repository migrations.
\set ON_ERROR_STOP on
begin;
create function pg_temp.assert_true(test boolean,label text) returns void language plpgsql as $$
begin if not coalesce(test,false) then raise exception 'FAIL: %',label; end if; end $$;
create function pg_temp.denied(q text,label text) returns void language plpgsql as $$
begin execute q; raise exception 'FAIL: %', label; exception when insufficient_privilege then return; end $$;
create function pg_temp.as_user(actor text,org text default 'wf_A') returns void language sql as $$
 select set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',actor,'org_id',org)::text,true);
$$;
create function pg_temp.id(i int) returns uuid language sql immutable as $$
 select ('a1000000-0000-4000-8000-' || lpad(i::text,12,'0'))::uuid;
$$;
set local role postgres;
insert into public.profiles(clerk_user_id,display_name) values ('wf_student','Owner'),('wf_admin','Admin'),('wf_other','Other');
insert into public.committees(organization_id,name) values ('wf_A','Test A'),('wf_B','Test B');
insert into public.committee_memberships (organization_id,clerk_user_id,role) values
 ('wf_A','wf_admin','admin'),('wf_B','wf_admin','admin'),('wf_A','wf_student','student'),('wf_A','wf_other','supervisor');
insert into storage.objects(bucket_id,name,metadata)
 select 'reimbursement-receipts','wf_A/'||pg_temp.id(i)::text||'.pdf','{"size":24,"mimetype":"application/pdf"}'::jsonb from generate_series(1,3) i;
insert into storage.objects(bucket_id,name,metadata) values ('reimbursement-receipts',
 'wf_A/'||pg_temp.id(1)::text||'/'||pg_temp.id(70)::text||'.png','{"size":42,"mimetype":"image/png"}');

insert into public.accounting_periods(id,organization_id,year,month) values(pg_temp.id(20),'wf_A',2026,1),(pg_temp.id(21),'wf_B',2026,1);
insert into public.wallets(id,organization_id,type,name,created_by) values (pg_temp.id(30),'wf_A','cash','A','wf_admin'),(pg_temp.id(31),'wf_B','cash','B','wf_admin');
insert into public.transactions(id,organization_id,title,amount_minor,type,status,from_wallet_id,to_wallet_id,period_id,created_by)
 select pg_temp.id(i),case when i=45 then 'wf_B' else 'wf_A' end,'Ledger item '||i,case when i=42 then 1201 else 1200 end,
   case when i=43 then 'income' else 'expense' end::public.transaction_type,case when i=44 then 'draft' else 'posted' end::public.transaction_status,
   case when i<>43 then pg_temp.id(case when i=45 then 31 else 30 end) end, case when i=43 then pg_temp.id(30) end,
   pg_temp.id(case when i=45 then 21 else 20 end),'wf_admin'
 from generate_series(41,45) i;

set local role authenticated;
select pg_temp.as_user('wf_student');
select public.submit_reimbursement('wf_A',pg_temp.id(i),case when i=1 then 1000 else 1200 end,'Private note',
 'DE86000000000000001234','Test.pdf','application/pdf',24) from generate_series(1,3) i;
select pg_temp.denied($$select public.review_reimbursement('wf_A',pg_temp.id(1),1,'request_correction','Private reason')$$,'owners cannot request admin corrections');
select pg_temp.as_user('wf_admin');
select pg_temp.assert_true(public.review_reimbursement('wf_A',pg_temp.id(1),1,'request_correction','Private reason'),'admin requests correction');
select pg_temp.assert_true(not public.complete_reimbursement('wf_A',pg_temp.id(1)),'legacy completion cannot bypass correction');
select pg_temp.assert_true(not public.resubmit_reimbursement('wf_A',pg_temp.id(1),2,1200),'admin cannot resubmit for owner');
select pg_temp.assert_true(not public.review_reimbursement('wf_A',pg_temp.id(1),2,'withdraw'),'admin cannot withdraw someone else’s claim');
select pg_temp.assert_true((select iban is null from public.get_reimbursement_for_review('wf_A',pg_temp.id(1))),'no full IBAN in correction review');

select pg_temp.as_user('wf_other');
select pg_temp.assert_true(not exists(select from public.list_reimbursements('wf_A')),'corrections private from other members');
select pg_temp.assert_true(not exists(select from public.reimbursement_history('wf_A',pg_temp.id(1))),'history hidden from non-owner');
select pg_temp.assert_true(not public.resubmit_reimbursement('wf_A',pg_temp.id(1),2,1200),'other member cannot change amount');
select pg_temp.denied($$select public.reimbursement_booking_choices('wf_A',pg_temp.id(1))$$,'supervisor cannot enumerate booking choices');

select pg_temp.as_user('wf_student');
select pg_temp.assert_true((select status='needs_correction' and correction_reason='Private reason'
  from public.list_reimbursements('wf_A',pg_temp.id(1))),'owner sees private actionable reason');
select pg_temp.assert_true(not public.resubmit_reimbursement('wf_A',pg_temp.id(1),2,1000),'resubmission must correct something');
select pg_temp.assert_true(not public.resubmit_reimbursement('wf_A',pg_temp.id(1),1,1200),'stale resubmission refused');
select pg_temp.assert_true(public.resubmit_reimbursement('wf_A',pg_temp.id(1),2,1200,pg_temp.id(70),'Replacement.png','image/png',42),'owner swaps receipt and amount on same ID');
select pg_temp.assert_true((select status='pending' and revision=3 and amount_cents=1200 and receipt_revision=pg_temp.id(70)
 and receipt_name='Replacement.png' and correction_reason is null from public.list_reimbursements('wf_A',pg_temp.id(1))),'review sees only the current revision');
select pg_temp.assert_true(public.review_reimbursement('wf_A',pg_temp.id(3),1,'withdraw'),'owner withdraws');
select pg_temp.denied($$select public.link_reimbursement_booking('wf_A',pg_temp.id(1),3,pg_temp.id(41))$$,'student cannot link');
select pg_temp.as_user('wf_admin','wf_B');
select pg_temp.denied($$select public.link_reimbursement_booking('wf_A',pg_temp.id(1),3,pg_temp.id(41))$$,'active org cannot be spoofed');
select pg_temp.assert_true(not exists(select from public.reimbursement_history('wf_A',pg_temp.id(1))),'history is also org scoped');
select pg_temp.as_user('wf_admin');
select pg_temp.assert_true(not public.complete_reimbursement('wf_A',pg_temp.id(3)),'withdrawn cannot be marked paid');
select pg_temp.assert_true((select completed_at is null and status='withdrawn' and iban is null from public.get_reimbursement_for_review('wf_A',pg_temp.id(3))),'withdrawn is not paid');
select pg_temp.assert_true(not public.review_reimbursement('wf_A',pg_temp.id(1),1,'complete'),'stale approval after amendment rejected');
select pg_temp.assert_true(not public.link_reimbursement_booking('wf_A',pg_temp.id(1),3,pg_temp.id(41)),'link is not a payment');
select pg_temp.assert_true(public.review_reimbursement('wf_A',pg_temp.id(1),3,'complete'),'admin confirms receipt of money');
select pg_temp.assert_true(public.complete_reimbursement('wf_A',pg_temp.id(2)),'second independent completed claim');
select pg_temp.assert_true((select array_agg(id)=array[pg_temp.id(41)] from public.reimbursement_booking_choices('wf_A',pg_temp.id(1))),'only same-org matching posted expenses');
select pg_temp.assert_true(not public.link_reimbursement_booking('wf_A',pg_temp.id(1),4,pg_temp.id(i)),'reject wrong amount/type/status/org '||i)
 from generate_series(42,45) i;
select pg_temp.assert_true(public.link_reimbursement_booking('wf_A',pg_temp.id(1),4,pg_temp.id(41)),'link existing expense');
select pg_temp.assert_true(not public.link_reimbursement_booking('wf_A',pg_temp.id(2),2,pg_temp.id(41)),'one expense cannot cover two requests');
select pg_temp.assert_true((select transaction_current from public.list_reimbursements('wf_A',pg_temp.id(1))),'matching booking active');
select pg_temp.as_user('wf_student');
select pg_temp.assert_true((select transaction_id is null and transaction_title is null and transaction_current is null from public.list_reimbursements('wf_A',pg_temp.id(1))),'booking details not visible to student');
select pg_temp.assert_true(not exists(select from public.get_reimbursement_for_review('wf_A',pg_temp.id(1))),'no full IBAN for owner');
select pg_temp.denied($$select * from app_private.reimbursement_events$$,'private audit has no direct table grants');

set local role postgres;
update public.transactions set superseded_at=now() where id=pg_temp.id(41);
set local role authenticated;
select pg_temp.as_user('wf_admin');
select pg_temp.assert_true((select not transaction_current from public.list_reimbursements('wf_A',pg_temp.id(1))),'superseded booking visibly inactive');
select pg_temp.assert_true(public.unlink_reimbursement_booking('wf_A',pg_temp.id(1),5),'admin releases obsolete link');
select pg_temp.assert_true(not public.link_reimbursement_booking('wf_A',pg_temp.id(1),6,pg_temp.id(41)),'cannot relink superseded ledger item');
select pg_temp.assert_true((select array_agg(event) = array['submitted','correction_requested','resubmitted','completed','linked','unlinked']
 from public.reimbursement_history('wf_A',pg_temp.id(1))),'ordered audit for whole lifecycle');
set local role postgres;
select pg_temp.assert_true((select count(*)=0 from app_private.reimbursement_payment_details where request_id in (pg_temp.id(1),pg_temp.id(3))),'terminal statuses physically purge full IBAN');
select pg_temp.assert_true((select count(*)=2 from app_private.reimbursement_events where transaction_ref=pg_temp.id(41)),'linked and released ID preserved for audit');
select pg_temp.assert_true(not exists(select from app_private.reimbursement_events e where to_jsonb(e)::text ~ 'Private note|Private reason|DE860000|Replacement.png'),'no sensitive content in event rows');
select pg_temp.assert_true((select count(*)=5 and bool_and(description is null and title like 'Ledger item %') from public.transactions where organization_id in ('wf_A','wf_B')),'linking creates no ledger items and copies no private content');
rollback;

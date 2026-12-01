-- Disposable synthetic fixture; no real records, no persistent changes.
begin;
insert into public.profiles(clerk_user_id, display_name) values ('cb_manager','Testleitung'),('cb_student','Private Testperson');
insert into public.committees(organization_id,name) values ('org_cb','Testklasse'),('org_cb_other','Andere Testklasse');
insert into public.committee_memberships(organization_id,clerk_user_id,role,status)
values ('org_cb','cb_manager','supervisor','active'),('org_cb','cb_student','student','active'),('org_cb_other','cb_manager','admin','active');
create temp table cb_refs(key text primary key, val uuid not null);
grant select,insert on cb_refs to authenticated;
insert into public.wallets(organization_id,name,type,created_by) values ('org_cb','Testkasse','cash','cb_manager'),('org_cb_other','Testkasse','cash','cb_manager');
insert into public.accounting_periods(organization_id,year,month) values ('org_cb',2026,12),('org_cb_other',2026,12);
insert into public.categories(organization_id,name,kind) values ('org_cb','Beitrag','income'),('org_cb','Testausgabe','expense'),('org_cb_other','Beitrag','income');

create function pg_temp.cb_book(org text, n bigint, title text, kind public.transaction_type, key text)
returns uuid language sql as $$
 select public.create_manual_transaction(org, n, kind, title, null, (select id from public.categories where organization_id = org and categories.kind = $4 limit 1),
  case when kind = 'expense' then w.id end, case when kind = 'income' then w.id end, p.id, '2026-12-01', key)
 from public.wallets w join public.accounting_periods p on p.organization_id = w.organization_id
 where w.organization_id = org and w.name = 'Testkasse' and p.year = 2026 and p.month = 12 limit 1;
$$;
create function pg_temp.cb_id(k text) returns uuid language sql as $$select val from pg_temp.cb_refs where key = k$$;
create function pg_temp.cb_expect_error(q text, expected text) returns void language plpgsql as $$
begin
  begin
    execute q;
  exception when others then
    if sqlerrm = expected then return; end if;
    raise;
  end;
  raise exception 'Expected % for %',expected,q;
end;
$$;

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"cb_manager","org_id":"org_cb_other","role":"authenticated"}',true);
insert into cb_refs values ('other',pg_temp.cb_book('org_cb_other',3000,'Fremd','income','cb-other'));
select set_config('request.jwt.claims','{"sub":"cb_manager","org_id":"org_cb","role":"authenticated"}',true);
insert into cb_refs values
  ('deposit',pg_temp.cb_book('org_cb',3000,'Sammelzahlung','income','cb-pool')),
  ('another',pg_temp.cb_book('org_cb',2000,'Andere Zahlung','income','cb-income')),
  ('sponsor',pg_temp.cb_book('org_cb',3000,'Sponsoring','income','sponsor-payment:cb-test')),
  ('expense',pg_temp.cb_book('org_cb',3000,'Ausgabe','expense','cb-expense')),
  ('plan',public.create_contribution_plan('org_cb','Beitrag',null,5000,'2026-12-01',true));
insert into cb_refs select 'student',id from public.contribution_dues where plan_id = pg_temp.cb_id('plan') and clerk_user_id = 'cb_student';
insert into cb_refs select 'manager',id from public.contribution_dues where plan_id = pg_temp.cb_id('plan') and clerk_user_id = 'cb_manager';
insert into cb_refs values
  ('p1',public.record_contribution_payment('org_cb',pg_temp.cb_id('student'),2000,'2026-12-01','cash','Privat','cb-payment-1')),
  ('p2',public.record_contribution_payment('org_cb',pg_temp.cb_id('manager'),1000,'2026-12-01','cash',null,'cb-payment-2')),
  ('p3',public.record_contribution_payment('org_cb',pg_temp.cb_id('student'),100,'2026-12-01','transfer',null,'cb-payment-3'));

do $$declare dep uuid := pg_temp.cb_id('deposit'); p1 uuid := pg_temp.cb_id('p1'); p2 uuid := pg_temp.cb_id('p2'); p3 uuid := pg_temp.cb_id('p3');
  link1 uuid; link2 uuid; rejected text; n bigint;
begin
  select count(*) into n from public.ledger_entries where organization_id = 'org_cb';
  if not exists (select 1 from public.contribution_booking_candidates('org_cb',p1,'sammel',0)
    where transaction_id = dep and remaining_minor = 3000) then raise exception 'Missing deposit'; end if;
  foreach rejected in array array['expense','other','sponsor'] loop
    perform pg_temp.cb_expect_error(format('select public.link_contribution_booking(%L,%L,%L)','org_cb',p1,pg_temp.cb_id(rejected)),'BOOKING_INELIGIBLE');
  end loop;
  link1 := public.link_contribution_booking('org_cb',p1,dep);
  if link1 <> public.link_contribution_booking('org_cb',p1,dep) then raise exception 'Retry not idempotent'; end if;
  if not exists (select 1 from public.contribution_booking_candidates('org_cb',p2,'Testkasse',0)
    where transaction_id = dep and remaining_minor = 1000) then raise exception 'Capacity incorrect'; end if;
  perform pg_temp.cb_expect_error(format('select public.link_contribution_booking(%L,%L,%L)','org_cb',p1,pg_temp.cb_id('another')),'PAYMENT_ALREADY_LINKED');
  link2 := public.link_contribution_booking('org_cb',p2,dep);
  perform pg_temp.cb_expect_error(format('select public.link_contribution_booking(%L,%L,%L)','org_cb',p3,dep),'BOOKING_CAPACITY');
  if exists (select 1 from public.contribution_booking_candidates('org_cb',p3) where transaction_id = dep) then raise exception 'Full deposit selectable'; end if;
  perform public.release_contribution_booking('org_cb',link2);
  perform public.link_contribution_booking('org_cb',p2,dep);
  perform pg_temp.cb_expect_error(format('select public.release_contribution_booking(%L,%L)','org_cb',link2),'LINK_NOT_ACTIVE');
  perform public.void_contribution_payment('org_cb',p2,'Doppelt erfasst');
  if exists (select 1 from public.contribution_booking_links where released_at is null and payment_id=p2) then raise exception 'Voided payment still reserved'; end if;
  perform pg_temp.cb_expect_error(format('select public.link_contribution_booking(%L,%L,%L)','org_cb',p2,dep),'PAYMENT_NOT_FOUND');
  perform public.link_contribution_booking('org_cb',p3,dep);
  if n <> (select count(*) from public.ledger_entries where organization_id='org_cb') then raise exception 'Unexpected movement'; end if;
  if (select count(*) from public.transactions where organization_id='org_cb') <> 4 then raise exception 'Unexpected booking'; end if;
end$$;

select set_config('request.jwt.claims','{"sub":"cb_student","org_id":"org_cb","role":"authenticated"}',true);
do $$begin
  if exists(select from public.contribution_booking_links) then raise exception 'Student sees private reconciliation'; end if;
  if exists(select from public.transparency_transactions where public_title like '%Privat%') then raise exception 'Private text copied to ledger'; end if;
  perform pg_temp.cb_expect_error(format('select public.link_contribution_booking(%L,%L,%L)','org_cb',pg_temp.cb_id('p1'),pg_temp.cb_id('deposit')),'FORBIDDEN');
  perform pg_temp.cb_expect_error(format('select * from public.contribution_booking_candidates(%L,%L)','org_cb',pg_temp.cb_id('p1')),'FORBIDDEN');
end$$;
select set_config('request.jwt.claims','{"sub":"cb_manager","org_id":"org_cb_other","role":"authenticated"}',true);
do $$begin
  if exists(select from public.contribution_booking_links) then raise exception 'Foreign class sees private links'; end if;
  perform pg_temp.cb_expect_error(format('select public.link_contribution_booking(%L,%L,%L)','org_cb',pg_temp.cb_id('p1'),pg_temp.cb_id('deposit')),'FORBIDDEN');
end$$;
-- Archive/correction of the original must release only metadata and leave private payments intact.
reset role;
update public.committee_memberships set role='admin' where organization_id='org_cb' and clerk_user_id='cb_manager';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"cb_manager","org_id":"org_cb","role":"authenticated"}',true);
select public.archive_transaction('org_cb',pg_temp.cb_id('deposit'),'Korrigieren','cb-archive');
do $$begin
  if exists (select from public.contribution_booking_links where transaction_id=pg_temp.cb_id('deposit') and released_at is null) then raise exception 'Inactive deposit is still linked'; end if;
  if not exists (select from public.contribution_payments where id=pg_temp.cb_id('p1') and voided_at is null) then raise exception 'Archiving voided a payment'; end if;
end$$;
-- Neither a generated sponsorship nor a manually linked sponsor booking loses its source on correction.
reset role;
insert into public.sponsor_companies(organization_id,name,status,pledged_amount_minor,created_by,ledger_transaction_id)
values ('org_cb','Testfirma','paid',2000,'cb_manager',pg_temp.cb_id('another'));
set local role authenticated;
do $$declare ref_key text; original public.transactions%rowtype; replacement uuid; p uuid := pg_temp.cb_id('p1');
begin
  foreach ref_key in array array['sponsor','another'] loop
    select * into original from public.transactions where id=pg_temp.cb_id(ref_key);
    replacement := public.correct_manual_transaction('org_cb', original.id, 3000, 'income', 'Korrigierter Eingang', null,
      original.category_id, null, original.to_wallet_id, 'Testkorrektur', 'cb-correct-' || ref_key);
    perform pg_temp.cb_expect_error(format('select public.link_contribution_booking(%L,%L,%L)','org_cb',p,replacement),'BOOKING_INELIGIBLE');
    if exists(select from public.contribution_booking_candidates('org_cb',p) where transaction_id=replacement)
      then raise exception 'Corrected sponsor income selectable'; end if;
  end loop;
end$$;
rollback;

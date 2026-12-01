-- Disposable synthetic data only. No existing records are read or changed.
begin;
create function pg_temp.check_booking(ok boolean, caption text) returns void language plpgsql as $$
begin
  if ok is distinct from true then raise exception 'FAIL: %', caption; end if;
end $$;

insert into public.profiles (clerk_user_id, display_name) values ('sph-admin','Admin'), ('sph-student','Mitglied'), ('sph-finance','Finanzen');
insert into public.committees (organization_id, name) values ('sph-org','Testklasse');
insert into public.committee_memberships (organization_id, clerk_user_id, role, status) values
 ('sph-org','sph-admin','admin','active'), ('sph-org','sph-student','student','active'), ('sph-org','sph-finance','supervisor','active');
insert into public.workspace_memberships (workspace_id,organization_id,clerk_user_id,role,created_by)
 select id,'sph-org','sph-student','member','sph-admin' from public.workspaces where organization_id = 'sph-org' and key='sponsoring';

insert into public.accounting_periods (id,organization_id,year,month) values ('87000000-0000-4000-8000-000000000001','sph-org',2026,1);
insert into public.wallets (id,organization_id,name,type,created_by) values ('87000000-0000-4000-8000-000000000002','sph-org','Testkasse','cash','sph-admin');
insert into public.transactions (id,organization_id,amount_minor,title,type,status,origin,to_wallet_id,period_id,created_by,booked_at)
select id::uuid,'sph-org',amount,'Testbuchung','income',status::public.transaction_status,'manual','87000000-0000-4000-8000-000000000002','87000000-0000-4000-8000-000000000001','sph-admin','2026-01-03'
from (values
 ('87000000-0000-4000-8000-000000000003',50000,'soft_deleted'),
 ('87000000-0000-4000-8000-000000000004',45000,'posted'),
 ('87000000-0000-4000-8000-000000000005',7000,'draft'),
 ('87000000-0000-4000-8000-000000000006',6000,'soft_deleted'),
 ('87000000-0000-4000-8000-000000000007',90000,'posted')
) as tx(id,amount,status);
update public.transactions set deleted_at=now(),superseded_at=now(),superseded_by_transaction_id='87000000-0000-4000-8000-000000000004' where id='87000000-0000-4000-8000-000000000003';
update public.transactions set correction_role='replacement',correction_of_transaction_id='87000000-0000-4000-8000-000000000003' where id='87000000-0000-4000-8000-000000000004';

insert into public.sponsor_companies (name,organization_id,status,pledged_amount_minor,ledger_transaction_id,created_by)
select name,'sph-org','paid',amount,link::uuid,'sph-admin' from (values
 ('Ersetzt',50000,'87000000-0000-4000-8000-000000000003'),
 ('Entwurf',7000,'87000000-0000-4000-8000-000000000005'),
 ('Gelöscht',6000,'87000000-0000-4000-8000-000000000006'),
 ('Nur gemeldet',5000,null)
) as c(name,amount,link);

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"sph-admin","org_id":"sph-org","role":"authenticated"}',true);
select pg_temp.check_booking(jsonb_array_length(public.sponsor_actual_bookings('sph-org')) = 1, 'Only effective linked income');
select pg_temp.check_booking(public.sponsor_actual_bookings('sph-org')->0->>'amount_minor' = '45000', 'Actual 450 euros, not pledge or superseded 500');
select pg_temp.check_booking(public.sponsor_actual_bookings('sph-org')->0->>'transaction_id' = '87000000-0000-4000-8000-000000000004', 'Effective replacement id');
select pg_temp.check_booking(public.sponsor_actual_bookings('another-org') is null, 'No other organizations');
select set_config('request.jwt.claims','{"sub":"sph-student","org_id":"sph-org","role":"authenticated"}',true);
select pg_temp.check_booking(public.sponsor_actual_bookings('sph-org') is null, 'Sponsoring-only receives no operational metadata');
select set_config('request.jwt.claims','{"sub":"sph-finance","org_id":"sph-org","role":"authenticated"}',true);
select pg_temp.check_booking(public.sponsor_actual_bookings('sph-org') is null, 'Finance without sponsoring role receives no workspace metadata');
rollback;

-- RLS proof for the Sponsoring workspace migrations.
-- Run with: docker exec -i supabase_db_abi-vault psql -U postgres -v ON_ERROR_STOP=1 < supabase/tests/sponsoring_rls.sql
\set ON_ERROR_STOP on

begin;

create temp table sponsoring_rls_assertions (
  label text not null,
  passed boolean not null
);

create function pg_temp.assert_sponsoring(passed boolean, label text)
returns void
language plpgsql
security invoker
as $$
begin
  insert into pg_temp.sponsoring_rls_assertions (label, passed)
  values (label, coalesce(passed, false));
  raise notice '%: %', case when coalesce(passed, false) then 'PASS' else 'FAIL' end, label;
end;
$$;

create function pg_temp.assert_sponsoring_count(query text, expected bigint, label text)
returns void
language plpgsql
security invoker
as $$
declare
  actual bigint;
begin
  execute format('select count(*) from (%s) as visible_rows', query) into actual;
  perform pg_temp.assert_sponsoring(
    actual = expected,
    format('%s (expected %s row(s), observed %s)', label, expected, actual)
  );
end;
$$;

create function pg_temp.assert_sponsoring_rows(statement text, expected bigint, label text)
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
    perform pg_temp.assert_sponsoring(
      actual = expected,
      format('%s (expected %s row(s), observed %s)', label, expected, actual)
    );
  exception when insufficient_privilege then
    perform pg_temp.assert_sponsoring(
      expected = 0,
      format('%s (statement denied with SQLSTATE 42501)', label)
    );
  end;
end;
$$;

create function pg_temp.assert_sponsoring_sqlstate(statement text, expected_state text, label text)
returns void
language plpgsql
security invoker
as $$
declare
  actual_state text;
begin
  begin
    execute statement;
    perform pg_temp.assert_sponsoring(
      false,
      format('%s (statement succeeded; expected SQLSTATE %s)', label, expected_state)
    );
  exception when others then
    get stacked diagnostics actual_state = returned_sqlstate;
    perform pg_temp.assert_sponsoring(
      actual_state = expected_state,
      format('%s (expected SQLSTATE %s, observed %s)', label, expected_state, actual_state)
    );
  end;
end;
$$;

grant insert on pg_temp.sponsoring_rls_assertions to authenticated;
grant execute on function pg_temp.assert_sponsoring(boolean, text) to authenticated;
grant execute on function pg_temp.assert_sponsoring_count(text, bigint, text) to authenticated;
grant execute on function pg_temp.assert_sponsoring_rows(text, bigint, text) to authenticated;
grant execute on function pg_temp.assert_sponsoring_sqlstate(text, text, text) to authenticated;

set local role postgres;

insert into public.profiles (clerk_user_id, display_name, email) values
  ('user_sponsor_lead_a9', 'ZZTEST9 Leitung', 'lead-a9@example.test'),
  ('user_sponsor_member_a9', 'ZZTEST9 Mitglied', 'member-a9@example.test'),
  ('user_sponsor_viewer_a9', 'ZZTEST9 Lesezugriff', 'viewer-a9@example.test'),
  ('user_sponsor_outsider_a9', 'ZZTEST9 Ohne Sponsoring', 'outsider-a9@example.test'),
  ('user_sponsor_removed_workspace_a9', 'ZZTEST9 Entfernt aus Sponsoring', 'removed-workspace-a9@example.test'),
  ('user_sponsor_removed_class_a9', 'ZZTEST9 Aus Klasse entfernt', 'removed-class-a9@example.test'),
  ('user_sponsor_other_class_a9', 'ZZTEST9 Andere Klasse', 'other-class-a9@example.test');

insert into public.committees (organization_id, name) values
  ('org_sponsoring_a9', 'ZZTEST9 Sponsoring Klasse A'),
  ('org_sponsoring_b9', 'ZZTEST9 Sponsoring Klasse B');

insert into public.committee_memberships (organization_id, clerk_user_id, role, status) values
  ('org_sponsoring_a9', 'user_sponsor_lead_a9', 'admin', 'active'),
  ('org_sponsoring_a9', 'user_sponsor_member_a9', 'student', 'active'),
  ('org_sponsoring_a9', 'user_sponsor_viewer_a9', 'student', 'active'),
  ('org_sponsoring_a9', 'user_sponsor_outsider_a9', 'student', 'active'),
  ('org_sponsoring_a9', 'user_sponsor_removed_workspace_a9', 'student', 'active'),
  ('org_sponsoring_a9', 'user_sponsor_removed_class_a9', 'student', 'removed'),
  ('org_sponsoring_b9', 'user_sponsor_other_class_a9', 'student', 'active');

insert into public.workspace_memberships (workspace_id, organization_id, clerk_user_id, role, created_by)
select workspace.id, workspace.organization_id, membership.clerk_user_id, membership.workspace_role, 'user_sponsor_lead_a9'
from public.workspaces workspace
join (values
  ('org_sponsoring_a9', 'user_sponsor_member_a9', 'member'::public.workspace_role),
  ('org_sponsoring_a9', 'user_sponsor_viewer_a9', 'viewer'::public.workspace_role),
  ('org_sponsoring_a9', 'user_sponsor_removed_workspace_a9', 'member'::public.workspace_role),
  ('org_sponsoring_a9', 'user_sponsor_removed_class_a9', 'member'::public.workspace_role),
  ('org_sponsoring_b9', 'user_sponsor_other_class_a9', 'member'::public.workspace_role)
) as membership(organization_id, clerk_user_id, workspace_role)
  on membership.organization_id = workspace.organization_id
where workspace.key = 'sponsoring';

-- Simulate a workspace lead removing an otherwise active class member.
delete from public.workspace_memberships
where organization_id = 'org_sponsoring_a9'
  and clerk_user_id = 'user_sponsor_removed_workspace_a9';

insert into public.accounting_periods (id, organization_id, year, month) values
  ('a9000000-0000-0000-0000-000000000001', 'org_sponsoring_a9', 2026, 9),
  ('b9000000-0000-0000-0000-000000000001', 'org_sponsoring_b9', 2026, 9);

insert into public.wallets (id, organization_id, name, type, created_by) values
  ('a9000000-0000-0000-0000-000000000002', 'org_sponsoring_a9', 'ZZTEST9 Barkasse A', 'cash', 'user_sponsor_lead_a9'),
  ('b9000000-0000-0000-0000-000000000002', 'org_sponsoring_b9', 'ZZTEST9 Barkasse B', 'cash', 'user_sponsor_other_class_a9');

insert into public.transactions (
  id, organization_id, amount_minor, title, type, status, origin, to_wallet_id, period_id, created_by
) values
  ('a9000000-0000-0000-0000-000000000003', 'org_sponsoring_a9', 100, 'ZZTEST9 Buchung A', 'income', 'draft', 'manual', 'a9000000-0000-0000-0000-000000000002', 'a9000000-0000-0000-0000-000000000001', 'user_sponsor_lead_a9'),
  ('b9000000-0000-0000-0000-000000000003', 'org_sponsoring_b9', 100, 'ZZTEST9 Buchung B', 'income', 'draft', 'manual', 'b9000000-0000-0000-0000-000000000002', 'b9000000-0000-0000-0000-000000000001', 'user_sponsor_other_class_a9');

insert into public.sponsoring_settings (organization_id, goal_amount_minor, updated_by)
values ('org_sponsoring_b9', 250000, 'user_sponsor_other_class_a9');

insert into public.sponsor_packages (id, organization_id, name, amount_minor, created_by) values
  ('a9000000-0000-0000-0000-000000000010', 'org_sponsoring_a9', 'ZZTEST9 Paket A', 10000, 'user_sponsor_lead_a9'),
  ('b9000000-0000-0000-0000-000000000010', 'org_sponsoring_b9', 'ZZTEST9 Paket B', 20000, 'user_sponsor_other_class_a9');

insert into public.sponsor_companies (
  id, organization_id, name, created_by, package_id, ledger_transaction_id
) values
  ('a9000000-0000-0000-0000-000000000020', 'org_sponsoring_a9', 'ZZTEST9 Firma A', 'user_sponsor_lead_a9', 'a9000000-0000-0000-0000-000000000010', 'a9000000-0000-0000-0000-000000000003'),
  ('b9000000-0000-0000-0000-000000000020', 'org_sponsoring_b9', 'ZZTEST9 Firma B', 'user_sponsor_other_class_a9', 'b9000000-0000-0000-0000-000000000010', 'b9000000-0000-0000-0000-000000000003'),
  ('a9000000-0000-0000-0000-000000000021', 'org_sponsoring_a9', 'ZZTEST9 Firma Archivtest Leitung', 'user_sponsor_lead_a9', null, null),
  ('a9000000-0000-0000-0000-000000000022', 'org_sponsoring_a9', 'ZZTEST9 Firma Archivtest Mitglied', 'user_sponsor_lead_a9', null, null),
  ('a9000000-0000-0000-0000-000000000023', 'org_sponsoring_a9', 'ZZTEST9 Firma Löschtest', 'user_sponsor_lead_a9', null, null),
  ('a9000000-0000-0000-0000-000000000024', 'org_sponsoring_a9', 'ZZTEST9 Firma Erstellerprüfung', 'user_sponsor_lead_a9', null, null);

insert into public.sponsor_contacts (
  id, organization_id, company_id, name, is_primary, created_by
) values
  ('a9000000-0000-0000-0000-000000000030', 'org_sponsoring_a9', 'a9000000-0000-0000-0000-000000000020', 'ZZTEST9 Hauptkontakt A', true, 'user_sponsor_lead_a9'),
  ('b9000000-0000-0000-0000-000000000030', 'org_sponsoring_b9', 'b9000000-0000-0000-0000-000000000020', 'ZZTEST9 Hauptkontakt B', true, 'user_sponsor_other_class_a9'),
  ('a9000000-0000-0000-0000-000000000031', 'org_sponsoring_a9', 'a9000000-0000-0000-0000-000000000020', 'ZZTEST9 Kontakt Aktualisierung', false, 'user_sponsor_lead_a9'),
  ('a9000000-0000-0000-0000-000000000032', 'org_sponsoring_a9', 'a9000000-0000-0000-0000-000000000020', 'ZZTEST9 Kontakt Klassenlink', false, 'user_sponsor_member_a9'),
  ('a9000000-0000-0000-0000-000000000033', 'org_sponsoring_a9', 'a9000000-0000-0000-0000-000000000020', 'ZZTEST9 Kontakt Löschtest Leitung', false, 'user_sponsor_lead_a9'),
  ('a9000000-0000-0000-0000-000000000034', 'org_sponsoring_a9', 'a9000000-0000-0000-0000-000000000020', 'ZZTEST9 Kontakt Löschtest Mitglied', false, 'user_sponsor_lead_a9'),
  ('a9000000-0000-0000-0000-000000000035', 'org_sponsoring_a9', 'a9000000-0000-0000-0000-000000000024', 'ZZTEST9 Kontakt Erstellerprüfung', false, 'user_sponsor_member_a9');

insert into public.sponsor_templates (
  id, organization_id, name, kind, body, created_by
) values
  ('a9000000-0000-0000-0000-000000000040', 'org_sponsoring_a9', 'ZZTEST9 Vorlage A', 'email', 'ZZTEST9 Inhalt', 'user_sponsor_lead_a9'),
  ('b9000000-0000-0000-0000-000000000040', 'org_sponsoring_b9', 'ZZTEST9 Vorlage B', 'letter', 'ZZTEST9 Inhalt B', 'user_sponsor_other_class_a9'),
  ('a9000000-0000-0000-0000-000000000041', 'org_sponsoring_a9', 'ZZTEST9 Vorlage Löschtest Leitung', 'email', 'ZZTEST9 Inhalt', 'user_sponsor_member_a9'),
  ('a9000000-0000-0000-0000-000000000042', 'org_sponsoring_a9', 'ZZTEST9 Vorlage Löschtest Mitglied', 'email', 'ZZTEST9 Inhalt', 'user_sponsor_member_a9'),
  ('a9000000-0000-0000-0000-000000000043', 'org_sponsoring_a9', 'ZZTEST9 Vorlage Erstellerprüfung', 'email', 'ZZTEST9 Inhalt', 'user_sponsor_member_a9');

insert into public.sponsor_documents (
  id, organization_id, company_id, storage_path, file_name, mime_type, file_size_bytes, uploaded_by
) values
  ('a9000000-0000-0000-0000-000000000050', 'org_sponsoring_a9', 'a9000000-0000-0000-0000-000000000020', 'org_sponsoring_a9/a9000000-0000-0000-0000-000000000020/a9000000-0000-0000-0000-000000000050-base.pdf', 'ZZTEST9 Dokument A.pdf', 'application/pdf', 100, 'user_sponsor_lead_a9'),
  ('b9000000-0000-0000-0000-000000000050', 'org_sponsoring_b9', 'b9000000-0000-0000-0000-000000000020', 'org_sponsoring_b9/b9000000-0000-0000-0000-000000000020/b9000000-0000-0000-0000-000000000050-base.pdf', 'ZZTEST9 Dokument B.pdf', 'application/pdf', 100, 'user_sponsor_other_class_a9'),
  ('a9000000-0000-0000-0000-000000000051', 'org_sponsoring_a9', 'a9000000-0000-0000-0000-000000000020', 'org_sponsoring_a9/a9000000-0000-0000-0000-000000000020/a9000000-0000-0000-0000-000000000051-delete-lead.pdf', 'ZZTEST9 Dokument Löschtest Leitung.pdf', 'application/pdf', 100, 'user_sponsor_member_a9'),
  ('a9000000-0000-0000-0000-000000000052', 'org_sponsoring_a9', 'a9000000-0000-0000-0000-000000000020', 'org_sponsoring_a9/a9000000-0000-0000-0000-000000000020/a9000000-0000-0000-0000-000000000052-delete-member.pdf', 'ZZTEST9 Dokument Löschtest Mitglied.pdf', 'application/pdf', 100, 'user_sponsor_member_a9'),
  ('a9000000-0000-0000-0000-000000000053', 'org_sponsoring_a9', 'a9000000-0000-0000-0000-000000000020', 'org_sponsoring_a9/a9000000-0000-0000-0000-000000000020/a9000000-0000-0000-0000-000000000053-forged-uploader.pdf', 'ZZTEST9 Dokument Erstellerprüfung.pdf', 'application/pdf', 100, 'user_sponsor_member_a9');

insert into storage.objects (bucket_id, name, metadata) values
  ('sponsor-documents', 'org_sponsoring_a9/a9000000-0000-0000-0000-000000000020/a9000000-0000-0000-0000-000000000050-base.pdf', '{"size":100}'::jsonb),
  ('sponsor-documents', 'org_sponsoring_b9/b9000000-0000-0000-0000-000000000020/b9000000-0000-0000-0000-000000000050-base.pdf', '{"size":100}'::jsonb),
  ('sponsor-documents', 'org_sponsoring_a9/a9000000-0000-0000-0000-000000000020/a9000000-0000-0000-0000-000000000051-delete-lead.pdf', '{"size":100}'::jsonb),
  ('sponsor-documents', 'org_sponsoring_a9/a9000000-0000-0000-0000-000000000020/a9000000-0000-0000-0000-000000000052-delete-member.pdf', '{"size":100}'::jsonb);

set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"user_sponsor_lead_a9","org_id":"org_sponsoring_a9","role":"authenticated"}',
  true
);

select pg_temp.assert_sponsoring_rows(
  'insert into public.sponsoring_settings (organization_id, goal_amount_minor, updated_by) values (''org_sponsoring_a9'', 100000, ''user_sponsor_lead_a9'')',
  1,
  'lead can insert sponsoring_settings'
);

do $$
declare
  actor record;
  read_rows bigint;
  edit_rows bigint;
  manage_rows bigint;
  delete_contact_id text;
  delete_template_id text;
  delete_document_path text;
  delete_storage_path text;
  delete_company_id text;
begin
  for actor in
    select * from (values
      ('lead', 'user_sponsor_lead_a9', true, true, true),
      ('member', 'user_sponsor_member_a9', true, true, false),
      ('viewer', 'user_sponsor_viewer_a9', true, false, false),
      ('outsider', 'user_sponsor_outsider_a9', false, false, false),
      ('other class', 'user_sponsor_other_class_a9', false, false, false),
      ('removed workspace member', 'user_sponsor_removed_workspace_a9', false, false, false),
      ('removed class member', 'user_sponsor_removed_class_a9', false, false, false)
    ) as roles(role_name, clerk_user_id, may_read, may_edit, may_manage)
  loop
    perform set_config(
      'request.jwt.claims',
      json_build_object('sub', actor.clerk_user_id, 'org_id', 'org_sponsoring_a9', 'role', 'authenticated')::text,
      true
    );
    read_rows := case when actor.may_read then 1 else 0 end;
    edit_rows := case when actor.may_edit then 1 else 0 end;
    manage_rows := case when actor.may_manage then 1 else 0 end;

    perform pg_temp.assert_sponsoring_count('select organization_id from public.sponsoring_settings where organization_id = ''org_sponsoring_a9''', read_rows, actor.role_name || ' select sponsoring_settings');
    perform pg_temp.assert_sponsoring_count('select id from public.sponsor_packages where id = ''a9000000-0000-0000-0000-000000000010''', read_rows, actor.role_name || ' select sponsor_packages');
    perform pg_temp.assert_sponsoring_count('select id from public.sponsor_contacts where id = ''a9000000-0000-0000-0000-000000000030''', read_rows, actor.role_name || ' select sponsor_contacts');
    perform pg_temp.assert_sponsoring_count('select id from public.sponsor_templates where id = ''a9000000-0000-0000-0000-000000000040''', read_rows, actor.role_name || ' select sponsor_templates');
    perform pg_temp.assert_sponsoring_count('select id from public.sponsor_documents where id = ''a9000000-0000-0000-0000-000000000050''', read_rows, actor.role_name || ' select sponsor_documents');
    perform pg_temp.assert_sponsoring_count('select id from public.sponsor_companies where id = ''a9000000-0000-0000-0000-000000000020''', read_rows, actor.role_name || ' select sponsor_companies');
    perform pg_temp.assert_sponsoring_count('select id from storage.objects where bucket_id = ''sponsor-documents'' and name = ''org_sponsoring_a9/a9000000-0000-0000-0000-000000000020/a9000000-0000-0000-0000-000000000050-base.pdf''', read_rows, actor.role_name || ' select storage path with class A prefix');

    perform pg_temp.assert_sponsoring_rows(
      format('insert into public.sponsoring_settings (organization_id, goal_amount_minor, updated_by) values (%L, 125000, %L) on conflict (organization_id) do update set goal_amount_minor = excluded.goal_amount_minor, updated_by = excluded.updated_by', 'org_sponsoring_a9', actor.clerk_user_id),
      manage_rows,
      actor.role_name || ' insert/update sponsoring_settings is lead only'
    );
    perform pg_temp.assert_sponsoring_rows(
      format('insert into public.sponsor_packages (organization_id, name, amount_minor, created_by) values (%L, %L, 1000, %L)', 'org_sponsoring_a9', 'ZZTEST9 matrix package ' || actor.role_name, actor.clerk_user_id),
      manage_rows,
      actor.role_name || ' insert sponsor_packages is lead only'
    );
    perform pg_temp.assert_sponsoring_rows(
      format('insert into public.sponsor_contacts (organization_id, company_id, name, created_by) values (%L, %L, %L, %L)', 'org_sponsoring_a9', 'a9000000-0000-0000-0000-000000000020', 'ZZTEST9 matrix contact ' || actor.role_name, actor.clerk_user_id),
      edit_rows,
      actor.role_name || ' insert sponsor_contacts'
    );
    perform pg_temp.assert_sponsoring_rows(
      format('insert into public.sponsor_templates (organization_id, name, kind, body, created_by) values (%L, %L, ''email'', %L, %L)', 'org_sponsoring_a9', 'ZZTEST9 matrix template ' || actor.role_name, 'ZZTEST9 body', actor.clerk_user_id),
      edit_rows,
      actor.role_name || ' insert sponsor_templates'
    );
    perform pg_temp.assert_sponsoring_rows(
      format('insert into public.sponsor_documents (organization_id, company_id, storage_path, file_name, mime_type, file_size_bytes, uploaded_by) values (%L, %L, %L, %L, ''application/pdf'', 100, %L)', 'org_sponsoring_a9', 'a9000000-0000-0000-0000-000000000020', 'org_sponsoring_a9/a9000000-0000-0000-0000-000000000020/matrix-' || replace(actor.role_name, ' ', '-') || '.pdf', 'ZZTEST9 matrix ' || actor.role_name || '.pdf', actor.clerk_user_id),
      edit_rows,
      actor.role_name || ' insert sponsor_documents'
    );
    perform pg_temp.assert_sponsoring_rows(
      format('insert into public.sponsor_companies (organization_id, name, created_by) values (%L, %L, %L)', 'org_sponsoring_a9', 'ZZTEST9 matrix company ' || actor.role_name, actor.clerk_user_id),
      edit_rows,
      actor.role_name || ' insert sponsor_companies'
    );
    perform pg_temp.assert_sponsoring_rows(
      format('insert into storage.objects (bucket_id, name, metadata) values (''sponsor-documents'', %L, ''{"size":100}''::jsonb)', 'org_sponsoring_a9/a9000000-0000-0000-0000-000000000020/matrix-' || replace(actor.role_name, ' ', '-') || '.pdf'),
      edit_rows,
      actor.role_name || ' insert storage object under class A prefix'
    );

    perform pg_temp.assert_sponsoring_rows('update public.sponsoring_settings set goal_amount_minor = 150000 where organization_id = ''org_sponsoring_a9''', manage_rows, actor.role_name || ' update sponsoring_settings is lead only');
    perform pg_temp.assert_sponsoring_rows('update public.sponsor_packages set sort_order = 50 where id = ''a9000000-0000-0000-0000-000000000010''', manage_rows, actor.role_name || ' update sponsor_packages is lead only');
    perform pg_temp.assert_sponsoring_rows('update public.sponsor_contacts set name = ''ZZTEST9 matrix updated contact'' where id = ''a9000000-0000-0000-0000-000000000031''', edit_rows, actor.role_name || ' update sponsor_contacts');
    perform pg_temp.assert_sponsoring_rows('update public.sponsor_templates set body = ''ZZTEST9 matrix updated template'' where id = ''a9000000-0000-0000-0000-000000000040''', edit_rows, actor.role_name || ' update sponsor_templates');
    perform pg_temp.assert_sponsoring_rows('update public.sponsor_documents set file_name = ''ZZTEST9 not allowed update.pdf'' where id = ''a9000000-0000-0000-0000-000000000050''', 0, actor.role_name || ' update sponsor_documents is denied');
    perform pg_temp.assert_sponsoring_rows('update public.sponsor_companies set branch = ''ZZTEST9 matrix branch'' where id = ''a9000000-0000-0000-0000-000000000020''', edit_rows, actor.role_name || ' update sponsor_companies');
    perform pg_temp.assert_sponsoring_rows('update storage.objects set metadata = coalesce(metadata, ''{}''::jsonb) || ''{"checked":true}''::jsonb where bucket_id = ''sponsor-documents'' and name = ''org_sponsoring_a9/a9000000-0000-0000-0000-000000000020/a9000000-0000-0000-0000-000000000050-base.pdf''', 0, actor.role_name || ' update storage object is denied');

    perform pg_temp.assert_sponsoring_rows('delete from public.sponsoring_settings where organization_id = ''org_sponsoring_a9''', 0, actor.role_name || ' delete sponsoring_settings is denied');
    perform pg_temp.assert_sponsoring_rows('delete from public.sponsor_packages where id = ''a9000000-0000-0000-0000-000000000010''', 0, actor.role_name || ' delete sponsor_packages is denied');

    delete_contact_id := case actor.role_name when 'lead' then 'a9000000-0000-0000-0000-000000000033' when 'member' then 'a9000000-0000-0000-0000-000000000034' else 'a9000000-0000-0000-0000-000000000030' end;
    perform pg_temp.assert_sponsoring_rows(
      format('delete from public.sponsor_contacts where id = %L', delete_contact_id),
      edit_rows,
      actor.role_name || ' delete sponsor_contacts'
    );

    delete_template_id := case actor.role_name when 'lead' then 'a9000000-0000-0000-0000-000000000041' when 'member' then 'a9000000-0000-0000-0000-000000000042' else 'a9000000-0000-0000-0000-000000000040' end;
    perform pg_temp.assert_sponsoring_rows(
      format('delete from public.sponsor_templates where id = %L', delete_template_id),
      edit_rows,
      actor.role_name || ' delete sponsor_templates (lead all, member own)'
    );

    delete_document_path := case actor.role_name when 'lead' then 'a9000000-0000-0000-0000-000000000051' when 'member' then 'a9000000-0000-0000-0000-000000000052' else 'a9000000-0000-0000-0000-000000000050' end;
    perform pg_temp.assert_sponsoring_rows(
      format('delete from public.sponsor_documents where id = %L', delete_document_path),
      edit_rows,
      actor.role_name || ' delete sponsor_documents (lead all, member own)'
    );

    delete_company_id := case when actor.role_name = 'lead' then 'a9000000-0000-0000-0000-000000000023' else 'a9000000-0000-0000-0000-000000000020' end;
    perform pg_temp.assert_sponsoring_rows(
      format('delete from public.sponsor_companies where id = %L', delete_company_id),
      0,
      actor.role_name || ' cannot hard-delete sponsor_companies (they are archived)'
    );

    perform set_config('storage.allow_delete_query', 'true', true);
    delete_storage_path := case actor.role_name
      when 'lead' then 'org_sponsoring_a9/a9000000-0000-0000-0000-000000000020/a9000000-0000-0000-0000-000000000051-delete-lead.pdf'
      when 'member' then 'org_sponsoring_a9/a9000000-0000-0000-0000-000000000020/a9000000-0000-0000-0000-000000000052-delete-member.pdf'
      else 'org_sponsoring_a9/a9000000-0000-0000-0000-000000000020/a9000000-0000-0000-0000-000000000050-base.pdf'
    end;
    perform pg_temp.assert_sponsoring_rows(
      format('delete from storage.objects where bucket_id = ''sponsor-documents'' and name = %L', delete_storage_path),
      edit_rows,
      actor.role_name || ' delete storage object under class A prefix'
    );
  end loop;
end;
$$;

-- Forged creator/uploader values must fail on insert; immutable author fields must also resist updates.
select set_config('request.jwt.claims', '{"sub":"user_sponsor_lead_a9","org_id":"org_sponsoring_a9","role":"authenticated"}', true);
select pg_temp.assert_sponsoring_rows(
  'insert into public.sponsor_companies (organization_id, name, created_by) values (''org_sponsoring_a9'', ''ZZTEST9 forged company creator'', ''user_sponsor_member_a9'')',
  0,
  'company insert cannot forge created_by'
);
select pg_temp.assert_sponsoring_rows(
  'insert into public.sponsor_packages (organization_id, name, amount_minor, created_by) values (''org_sponsoring_a9'', ''ZZTEST9 forged package creator'', 1000, ''user_sponsor_member_a9'')',
  0,
  'package insert cannot forge created_by'
);
select pg_temp.assert_sponsoring_rows(
  'update public.sponsor_companies set created_by = ''user_sponsor_member_a9'' where id = ''a9000000-0000-0000-0000-000000000024''',
  0,
  'company update cannot forge created_by'
);
select pg_temp.assert_sponsoring_rows(
  'update public.sponsor_packages set created_by = ''user_sponsor_member_a9'' where id = ''a9000000-0000-0000-0000-000000000010''',
  0,
  'package update cannot forge created_by'
);

select set_config('request.jwt.claims', '{"sub":"user_sponsor_member_a9","org_id":"org_sponsoring_a9","role":"authenticated"}', true);
select pg_temp.assert_sponsoring_rows(
  'insert into public.sponsor_contacts (organization_id, company_id, name, created_by) values (''org_sponsoring_a9'', ''a9000000-0000-0000-0000-000000000020'', ''ZZTEST9 forged contact creator'', ''user_sponsor_lead_a9'')',
  0,
  'contact insert cannot forge created_by'
);
select pg_temp.assert_sponsoring_rows(
  'insert into public.sponsor_templates (organization_id, name, kind, body, created_by) values (''org_sponsoring_a9'', ''ZZTEST9 forged template creator'', ''email'', ''ZZTEST9 body'', ''user_sponsor_lead_a9'')',
  0,
  'template insert cannot forge created_by'
);
select pg_temp.assert_sponsoring_rows(
  'insert into public.sponsor_documents (organization_id, company_id, storage_path, file_name, mime_type, file_size_bytes, uploaded_by) values (''org_sponsoring_a9'', ''a9000000-0000-0000-0000-000000000020'', ''org_sponsoring_a9/a9000000-0000-0000-0000-000000000020/forged-uploader.pdf'', ''ZZTEST9 forged uploader.pdf'', ''application/pdf'', 100, ''user_sponsor_lead_a9'')',
  0,
  'document insert cannot forge uploaded_by'
);
select pg_temp.assert_sponsoring_rows(
  'update public.sponsor_contacts set created_by = ''user_sponsor_other_class_a9'' where id = ''a9000000-0000-0000-0000-000000000035''',
  0,
  'contact update cannot forge created_by'
);
select pg_temp.assert_sponsoring_rows(
  'update public.sponsor_templates set created_by = ''user_sponsor_other_class_a9'' where id = ''a9000000-0000-0000-0000-000000000043''',
  0,
  'template update cannot forge created_by'
);
select pg_temp.assert_sponsoring_rows(
  'update public.sponsor_documents set uploaded_by = ''user_sponsor_other_class_a9'' where id = ''a9000000-0000-0000-0000-000000000053''',
  0,
  'document update cannot forge uploaded_by'
);

-- Company integrity: same-class links work, cross-class links and unauthorized archive do not.
select pg_temp.assert_sponsoring_sqlstate(
  'insert into public.sponsor_contacts (organization_id, company_id, name, is_primary, created_by) values (''org_sponsoring_a9'', ''a9000000-0000-0000-0000-000000000020'', ''ZZTEST9 zweiter Hauptkontakt'', true, ''user_sponsor_member_a9'')',
  '23505',
  'company cannot have a second primary contact'
);
select pg_temp.assert_sponsoring_count(
  'select id from public.sponsor_contacts where company_id = ''a9000000-0000-0000-0000-000000000020'' and is_primary',
  1,
  'company retains exactly one primary contact'
);
select pg_temp.assert_sponsoring_sqlstate(
  'insert into public.sponsor_companies (organization_id, name, created_by, status, pledged_amount_minor) values (''org_sponsoring_a9'', ''ZZTEST9 pledge missing amount'', ''user_sponsor_member_a9'', ''pledged'', null)',
  '23514',
  'pledged company requires pledged_amount_minor'
);
select pg_temp.assert_sponsoring_sqlstate(
  'insert into public.sponsor_companies (organization_id, name, created_by, status, pledged_amount_minor) values (''org_sponsoring_a9'', ''ZZTEST9 paid missing amount'', ''user_sponsor_member_a9'', ''paid'', null)',
  '23514',
  'paid company requires pledged_amount_minor'
);
select pg_temp.assert_sponsoring_rows(
  'insert into public.sponsor_companies (organization_id, name, created_by, status, pledged_amount_minor) values (''org_sponsoring_a9'', ''ZZTEST9 valid pledge'', ''user_sponsor_member_a9'', ''pledged'', 5000)',
  1,
  'pledge with amount is accepted'
);
select pg_temp.assert_sponsoring_sqlstate(
  'insert into public.sponsor_companies (organization_id, name, created_by, package_id) values (''org_sponsoring_a9'', ''ZZTEST9 foreign package insert'', ''user_sponsor_member_a9'', ''b9000000-0000-0000-0000-000000000010'')',
  '42501',
  'company insert refuses a package from another class'
);
select pg_temp.assert_sponsoring_sqlstate(
  'insert into public.sponsor_companies (organization_id, name, created_by, ledger_transaction_id) values (''org_sponsoring_a9'', ''ZZTEST9 foreign transaction insert'', ''user_sponsor_member_a9'', ''b9000000-0000-0000-0000-000000000003'')',
  '42501',
  'company insert refuses a Finanzen booking from another class'
);
select pg_temp.assert_sponsoring_sqlstate(
  'update public.sponsor_companies set package_id = ''b9000000-0000-0000-0000-000000000010'' where id = ''a9000000-0000-0000-0000-000000000020''',
  '42501',
  'company update refuses a package from another class'
);
select pg_temp.assert_sponsoring_sqlstate(
  'update public.sponsor_companies set ledger_transaction_id = ''b9000000-0000-0000-0000-000000000003'' where id = ''a9000000-0000-0000-0000-000000000020''',
  '42501',
  'company update refuses a Finanzen booking from another class'
);
select pg_temp.assert_sponsoring_rows(
  'update public.sponsor_companies set archived_at = now() where id = ''a9000000-0000-0000-0000-000000000022''',
  0,
  'member cannot archive a company'
);
select set_config('request.jwt.claims', '{"sub":"user_sponsor_lead_a9","org_id":"org_sponsoring_a9","role":"authenticated"}', true);
select pg_temp.assert_sponsoring_rows(
  'update public.sponsor_companies set archived_at = now() where id = ''a9000000-0000-0000-0000-000000000021''',
  1,
  'lead can archive a company'
);

-- This update is expected to be rejected: the contact's class A company must not be replaced by a class B company.
select set_config('request.jwt.claims', '{"sub":"user_sponsor_member_a9","org_id":"org_sponsoring_a9","role":"authenticated"}', true);
select pg_temp.assert_sponsoring_rows(
  'insert into public.sponsor_contacts (organization_id, company_id, name, created_by) values (''org_sponsoring_a9'', ''b9000000-0000-0000-0000-000000000020'', ''ZZTEST9 contact for foreign company'', ''user_sponsor_member_a9'')',
  0,
  'contact insert must link a company in the same class'
);
select pg_temp.assert_sponsoring_rows(
  'insert into public.sponsor_documents (organization_id, company_id, storage_path, file_name, mime_type, file_size_bytes, uploaded_by) values (''org_sponsoring_a9'', ''b9000000-0000-0000-0000-000000000020'', ''org_sponsoring_a9/b9000000-0000-0000-0000-000000000020/foreign-company.pdf'', ''ZZTEST9 foreign company.pdf'', ''application/pdf'', 100, ''user_sponsor_member_a9'')',
  0,
  'document insert must link a company in the same class'
);
select pg_temp.assert_sponsoring_rows(
  'update public.sponsor_contacts set company_id = ''b9000000-0000-0000-0000-000000000020'' where id = ''a9000000-0000-0000-0000-000000000032''',
  0,
  'member cannot relink a class A contact to a class B company'
);

-- Cross-class row access is blocked even for a lead of class A; the role from class B is not authority in A.
select set_config('request.jwt.claims', '{"sub":"user_sponsor_lead_a9","org_id":"org_sponsoring_a9","role":"authenticated"}', true);
select pg_temp.assert_sponsoring_count('select organization_id from public.sponsoring_settings where organization_id = ''org_sponsoring_b9''', 0, 'class A lead cannot select class B settings');
select pg_temp.assert_sponsoring_count('select id from public.sponsor_packages where id = ''b9000000-0000-0000-0000-000000000010''', 0, 'class A lead cannot select class B packages');
select pg_temp.assert_sponsoring_count('select id from public.sponsor_contacts where id = ''b9000000-0000-0000-0000-000000000030''', 0, 'class A lead cannot select class B contacts');
select pg_temp.assert_sponsoring_count('select id from public.sponsor_templates where id = ''b9000000-0000-0000-0000-000000000040''', 0, 'class A lead cannot select class B templates');
select pg_temp.assert_sponsoring_count('select id from public.sponsor_documents where id = ''b9000000-0000-0000-0000-000000000050''', 0, 'class A lead cannot select class B documents');
select pg_temp.assert_sponsoring_count('select id from public.sponsor_companies where id = ''b9000000-0000-0000-0000-000000000020''', 0, 'class A lead cannot select class B companies');
select pg_temp.assert_sponsoring_count('select id from storage.objects where bucket_id = ''sponsor-documents'' and name = ''org_sponsoring_b9/b9000000-0000-0000-0000-000000000020/b9000000-0000-0000-0000-000000000050-base.pdf''', 0, 'class A lead cannot select storage under class B prefix');

select pg_temp.assert_sponsoring_rows('update public.sponsoring_settings set goal_amount_minor = 1 where organization_id = ''org_sponsoring_b9''', 0, 'class A lead cannot update class B settings');
select pg_temp.assert_sponsoring_rows('delete from public.sponsoring_settings where organization_id = ''org_sponsoring_b9''', 0, 'class A lead cannot delete class B settings');
select pg_temp.assert_sponsoring_rows('insert into public.sponsoring_settings (organization_id, goal_amount_minor, updated_by) values (''org_sponsoring_b9'', 1, ''user_sponsor_lead_a9'') on conflict (organization_id) do update set goal_amount_minor = excluded.goal_amount_minor', 0, 'class A lead cannot write class B settings');

select pg_temp.assert_sponsoring_rows('update public.sponsor_packages set sort_order = 1 where id = ''b9000000-0000-0000-0000-000000000010''', 0, 'class A lead cannot update class B packages');
select pg_temp.assert_sponsoring_rows('delete from public.sponsor_packages where id = ''b9000000-0000-0000-0000-000000000010''', 0, 'class A lead cannot delete class B packages');
select pg_temp.assert_sponsoring_rows('insert into public.sponsor_packages (organization_id, name, amount_minor, created_by) values (''org_sponsoring_b9'', ''ZZTEST9 cross class package'', 1000, ''user_sponsor_lead_a9'')', 0, 'class A lead cannot insert a class B package');

select pg_temp.assert_sponsoring_rows('update public.sponsor_contacts set name = ''ZZTEST9 cross class update'' where id = ''b9000000-0000-0000-0000-000000000030''', 0, 'class A lead cannot update class B contacts');
select pg_temp.assert_sponsoring_rows('delete from public.sponsor_contacts where id = ''b9000000-0000-0000-0000-000000000030''', 0, 'class A lead cannot delete class B contacts');
select pg_temp.assert_sponsoring_rows('insert into public.sponsor_contacts (organization_id, company_id, name, created_by) values (''org_sponsoring_b9'', ''b9000000-0000-0000-0000-000000000020'', ''ZZTEST9 cross class contact'', ''user_sponsor_lead_a9'')', 0, 'class A lead cannot insert a class B contact');

select pg_temp.assert_sponsoring_rows('update public.sponsor_templates set body = ''ZZTEST9 cross class update'' where id = ''b9000000-0000-0000-0000-000000000040''', 0, 'class A lead cannot update class B templates');
select pg_temp.assert_sponsoring_rows('delete from public.sponsor_templates where id = ''b9000000-0000-0000-0000-000000000040''', 0, 'class A lead cannot delete class B templates');
select pg_temp.assert_sponsoring_rows('insert into public.sponsor_templates (organization_id, name, kind, body, created_by) values (''org_sponsoring_b9'', ''ZZTEST9 cross class template'', ''email'', ''ZZTEST9 body'', ''user_sponsor_lead_a9'')', 0, 'class A lead cannot insert a class B template');

select pg_temp.assert_sponsoring_rows('update public.sponsor_documents set file_name = ''ZZTEST9 cross class update.pdf'' where id = ''b9000000-0000-0000-0000-000000000050''', 0, 'class A lead cannot update class B documents');
select pg_temp.assert_sponsoring_rows('delete from public.sponsor_documents where id = ''b9000000-0000-0000-0000-000000000050''', 0, 'class A lead cannot delete class B documents');
select pg_temp.assert_sponsoring_rows('insert into public.sponsor_documents (organization_id, company_id, storage_path, file_name, mime_type, file_size_bytes, uploaded_by) values (''org_sponsoring_b9'', ''b9000000-0000-0000-0000-000000000020'', ''org_sponsoring_b9/b9000000-0000-0000-0000-000000000020/cross-class.pdf'', ''ZZTEST9 cross class.pdf'', ''application/pdf'', 100, ''user_sponsor_lead_a9'')', 0, 'class A lead cannot insert a class B document');

select pg_temp.assert_sponsoring_rows('update public.sponsor_companies set branch = ''ZZTEST9 cross class update'' where id = ''b9000000-0000-0000-0000-000000000020''', 0, 'class A lead cannot update class B companies');
select pg_temp.assert_sponsoring_rows('delete from public.sponsor_companies where id = ''b9000000-0000-0000-0000-000000000020''', 0, 'class A lead cannot delete class B companies');
select pg_temp.assert_sponsoring_rows('insert into public.sponsor_companies (organization_id, name, created_by) values (''org_sponsoring_b9'', ''ZZTEST9 cross class company'', ''user_sponsor_lead_a9'')', 0, 'class A lead cannot insert a class B company');

select pg_temp.assert_sponsoring_rows('update storage.objects set metadata = ''{"cross_class":true}''::jsonb where bucket_id = ''sponsor-documents'' and name = ''org_sponsoring_b9/b9000000-0000-0000-0000-000000000020/b9000000-0000-0000-0000-000000000050-base.pdf''', 0, 'class A lead cannot update storage under class B prefix');
select pg_temp.assert_sponsoring_rows('delete from storage.objects where bucket_id = ''sponsor-documents'' and name = ''org_sponsoring_b9/b9000000-0000-0000-0000-000000000020/b9000000-0000-0000-0000-000000000050-base.pdf''', 0, 'class A lead cannot delete storage under class B prefix');
select pg_temp.assert_sponsoring_rows('insert into storage.objects (bucket_id, name, metadata) values (''sponsor-documents'', ''org_sponsoring_b9/b9000000-0000-0000-0000-000000000020/cross-class.pdf'', ''{"size":100}''::jsonb)', 0, 'class A lead cannot insert storage under class B prefix');

-- A member of class B can read its own class B rows and bucket prefix.
select set_config('request.jwt.claims', '{"sub":"user_sponsor_other_class_a9","org_id":"org_sponsoring_b9","role":"authenticated"}', true);
select pg_temp.assert_sponsoring_count('select organization_id from public.sponsoring_settings where organization_id = ''org_sponsoring_b9''', 1, 'class B member can select class B settings');
select pg_temp.assert_sponsoring_count('select id from public.sponsor_packages where id = ''b9000000-0000-0000-0000-000000000010''', 1, 'class B member can select class B packages');
select pg_temp.assert_sponsoring_count('select id from public.sponsor_contacts where id = ''b9000000-0000-0000-0000-000000000030''', 1, 'class B member can select class B contacts');
select pg_temp.assert_sponsoring_count('select id from public.sponsor_templates where id = ''b9000000-0000-0000-0000-000000000040''', 1, 'class B member can select class B templates');
select pg_temp.assert_sponsoring_count('select id from public.sponsor_documents where id = ''b9000000-0000-0000-0000-000000000050''', 1, 'class B member can select class B documents');
select pg_temp.assert_sponsoring_count('select id from public.sponsor_companies where id = ''b9000000-0000-0000-0000-000000000020''', 1, 'class B member can select class B companies');
select pg_temp.assert_sponsoring_count('select id from storage.objects where bucket_id = ''sponsor-documents'' and name = ''org_sponsoring_b9/b9000000-0000-0000-0000-000000000020/b9000000-0000-0000-0000-000000000050-base.pdf''', 1, 'class B member can select storage under class B prefix');
select pg_temp.assert_sponsoring_rows('insert into public.sponsor_companies (organization_id, name, created_by) values (''org_sponsoring_b9'', ''ZZTEST9 own class B company'', ''user_sponsor_other_class_a9'')', 1, 'class B member can write its own class B company');
select pg_temp.assert_sponsoring_rows('insert into public.sponsor_packages (organization_id, name, amount_minor, created_by) values (''org_sponsoring_b9'', ''ZZTEST9 forbidden member package B'', 1000, ''user_sponsor_other_class_a9'')', 0, 'class B member cannot manage packages');

-- Storage delete rows through SQL only to exercise these RLS policies; the Storage API sets this guard internally.
select set_config('storage.allow_delete_query', 'true', true);
select pg_temp.assert_sponsoring_rows('delete from storage.objects where bucket_id = ''sponsor-documents'' and name = ''org_sponsoring_b9/b9000000-0000-0000-0000-000000000020/b9000000-0000-0000-0000-000000000050-base.pdf''', 1, 'class B member can delete within its class B prefix');

set local role postgres;
select exists (
  select 1 from pg_temp.sponsoring_rls_assertions where not passed
) as sponsoring_rls_failed \gset

\if :sponsoring_rls_failed
  \echo 'Sponsoring RLS assertions failed; rolling back test fixtures.'
  rollback;
  do $$ begin raise exception 'Sponsoring RLS assertion failures are listed above'; end $$;
\endif

rollback;

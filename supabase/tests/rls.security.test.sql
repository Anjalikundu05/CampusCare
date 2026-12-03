create extension if not exists pgtap with schema extensions;

begin;
select extensions.plan(8);
select extensions.lives_ok($$do $setup$
declare
  patient_a uuid := gen_random_uuid();
  patient_b uuid := gen_random_uuid();
  responder_a uuid := gen_random_uuid();
  responder_b uuid := gen_random_uuid();
  desk_user uuid := gen_random_uuid();
  officer_user uuid := gen_random_uuid();
  officer_id uuid := gen_random_uuid();
  department_id uuid := gen_random_uuid();
  location_id uuid := gen_random_uuid();
  appointment_today uuid := gen_random_uuid();
  appointment_yesterday uuid := gen_random_uuid();
  slot_today uuid := gen_random_uuid();
  slot_yesterday uuid := gen_random_uuid();
  slot_reserved uuid := gen_random_uuid();
  queue_id uuid := gen_random_uuid();
  incident_a uuid := gen_random_uuid();
  incident_b uuid := gen_random_uuid();
  patient_insert_incident uuid := gen_random_uuid();
  patient_insert_appointment uuid := gen_random_uuid();
  notification_id uuid := gen_random_uuid();
  today_start timestamptz :=
    (date_trunc('day', timezone('Asia/Kolkata', now())) + interval '12 hours')
      at time zone 'Asia/Kolkata';
  yesterday_start timestamptz :=
    (date_trunc('day', timezone('Asia/Kolkata', now())) - interval '1 day' + interval '12 hours')
      at time zone 'Asia/Kolkata';
begin
  perform set_config('campuscare.sec.patient_a', patient_a::text, true);
  perform set_config('campuscare.sec.patient_b', patient_b::text, true);
  perform set_config('campuscare.sec.responder_a', responder_a::text, true);
  perform set_config('campuscare.sec.responder_b', responder_b::text, true);
  perform set_config('campuscare.sec.desk', desk_user::text, true);
  perform set_config('campuscare.sec.officer', officer_user::text, true);
  perform set_config('campuscare.sec.officer_id', officer_id::text, true);
  perform set_config('campuscare.sec.location', location_id::text, true);
  perform set_config('campuscare.sec.appt_today', appointment_today::text, true);
  perform set_config('campuscare.sec.appt_yesterday', appointment_yesterday::text, true);
  perform set_config('campuscare.sec.slot_reserved', slot_reserved::text, true);
  perform set_config('campuscare.sec.queue', queue_id::text, true);
  perform set_config('campuscare.sec.incident_a', incident_a::text, true);
  perform set_config('campuscare.sec.incident_b', incident_b::text, true);
  perform set_config('campuscare.sec.patient_insert_incident', patient_insert_incident::text, true);
  perform set_config('campuscare.sec.patient_insert_appointment', patient_insert_appointment::text, true);
  perform set_config('campuscare.sec.notification', notification_id::text, true);

  insert into auth.users (
    id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  )
  values
    (patient_a, 'authenticated', 'authenticated', patient_a::text || '@rls-security.invalid', '', now(),
      '{"provider":"email","providers":["email"]}', '{"full_name":"Security Patient A"}', now(), now()),
    (patient_b, 'authenticated', 'authenticated', patient_b::text || '@rls-security.invalid', '', now(),
      '{"provider":"email","providers":["email"]}', '{"full_name":"Security Patient B"}', now(), now()),
    (responder_a, 'authenticated', 'authenticated', responder_a::text || '@rls-security.invalid', '', now(),
      '{"provider":"email","providers":["email"]}', '{"full_name":"Security Responder A"}', now(), now()),
    (responder_b, 'authenticated', 'authenticated', responder_b::text || '@rls-security.invalid', '', now(),
      '{"provider":"email","providers":["email"]}', '{"full_name":"Security Responder B"}', now(), now()),
    (desk_user, 'authenticated', 'authenticated', desk_user::text || '@rls-security.invalid', '', now(),
      '{"provider":"email","providers":["email"]}', '{"full_name":"Security OPD Desk"}', now(), now()),
    (officer_user, 'authenticated', 'authenticated', officer_user::text || '@rls-security.invalid', '', now(),
      '{"provider":"email","providers":["email"]}', '{"full_name":"Security Officer"}', now(), now());

  update public.profiles set role = 'responder' where id in (responder_a, responder_b);
  update public.profiles set role = 'opd_desk' where id = desk_user;
  update public.profiles set role = 'medical_officer' where id = officer_user;

  insert into public.departments (id, name)
  values (department_id, 'RLS Security Test Department');

  insert into public.officer_profiles (id, profile_id, department_id, designation, room_label)
  values (officer_id, officer_user, department_id, 'Security Test Officer', 'Room S1');

  insert into public.availability_slots (id, officer_id, slot_start, slot_end, is_booked)
  values
    (slot_today, officer_id, today_start, today_start + interval '30 minutes', true),
    (slot_yesterday, officer_id, yesterday_start, yesterday_start + interval '30 minutes', true),
    (slot_reserved, officer_id, now() + interval '2 days', now() + interval '2 days 30 minutes', true);

  insert into public.appointments (id, patient_id, officer_id, slot_id, reason_category)
  values
    (appointment_today, patient_a, officer_id, slot_today, 'Security test'),
    (appointment_yesterday, patient_b, officer_id, slot_yesterday, 'Security test');

  insert into public.opd_queue_entries (
    id, appointment_id, patient_id, officer_id, queue_date, token_number, queue_order, status
  )
  values (
    queue_id,
    appointment_today,
    patient_a,
    officer_id,
    (timezone('Asia/Kolkata', now()))::date,
    731,
    1,
    'waiting'
  );

  insert into public.campus_locations (id, name, zone)
  values (location_id, 'RLS Security Test Point', 'Central');

  insert into public.incidents (id, reporter_id, type, location_id, assigned_to)
  values
    (incident_a, patient_a, 'other', location_id, responder_a),
    (incident_b, patient_b, 'other', location_id, responder_b);

  insert into public.notifications (id, user_id, type, title, body)
  values (notification_id, patient_a, 'system_alert', 'Security Test', 'Notification fixture');

  create schema rls_security_evil;
  create table rls_security_evil.profiles (id uuid, role public.user_role);
  insert into rls_security_evil.profiles values (patient_a, 'admin');
end;
$setup$;$$, 'Assertion group: setup');

set local role authenticated;
select set_config('request.jwt.claim.sub', current_setting('campuscare.sec.patient_a'), true);
select set_config(
  'request.jwt.claims',
  jsonb_build_object('sub', current_setting('campuscare.sec.patient_a'), 'role', 'authenticated')::text,
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select extensions.lives_ok($$do $patient_tests$
declare
  patient_a uuid := current_setting('campuscare.sec.patient_a')::uuid;
  appointment_a uuid := current_setting('campuscare.sec.appt_today')::uuid;
  appointment_b uuid := current_setting('campuscare.sec.appt_yesterday')::uuid;
  incident_a uuid := current_setting('campuscare.sec.incident_a')::uuid;
  incident_b uuid := current_setting('campuscare.sec.incident_b')::uuid;
  location_id uuid := current_setting('campuscare.sec.location')::uuid;
  reserved_slot uuid := current_setting('campuscare.sec.slot_reserved')::uuid;
  officer_id uuid := current_setting('campuscare.sec.officer_id')::uuid;
  responder_b uuid := current_setting('campuscare.sec.responder_b')::uuid;
  rejected boolean;
  changed integer;
begin
  if public.current_role() <> 'patient' then
    raise exception 'current_role did not return Patient A role';
  end if;

  if (select count(*) from public.appointments where id = appointment_a) <> 1
    or (select count(*) from public.appointments where id = appointment_b) <> 0
  then
    raise exception 'patient appointment isolation failed';
  end if;

  if (select count(*) from public.incidents where id = incident_a) <> 1
    or (select count(*) from public.incidents where id = incident_b) <> 0
  then
    raise exception 'patient incident isolation failed';
  end if;

  rejected := false;
  begin
    update public.profiles set role = 'admin' where id = patient_a;
  exception when others then
    rejected := true;
  end;
  if not rejected or (select role from public.profiles where id = patient_a) <> 'patient' then
    raise exception 'patient role escalation was not rejected';
  end if;

  rejected := false;
  begin
    update public.appointments
    set status = 'cancelled', note = 'tampered protected note'
    where id = appointment_a;
  exception when others then
    rejected := true;
  end;
  if not rejected then
    raise exception 'patient changed protected appointment fields';
  end if;

  rejected := false;
  begin
    update public.appointments set status = 'completed' where id = appointment_a;
  exception when others then
    rejected := true;
  end;
  if not rejected then
    raise exception 'patient changed appointment status to a non-cancellation state';
  end if;

  rejected := false;
  begin
    insert into public.appointments (
      id, patient_id, officer_id, slot_id, reason_category, status
    )
    values (
      current_setting('campuscare.sec.patient_insert_appointment')::uuid,
      patient_a,
      officer_id,
      reserved_slot,
      'Security test',
      'completed'
    );
  exception when others then
    rejected := true;
  end;
  if not rejected then
    raise exception 'patient inserted appointment with protected status';
  end if;

  rejected := false;
  begin
    update public.notifications
    set title = 'tampered title'
    where id = current_setting('campuscare.sec.notification')::uuid;
  exception when insufficient_privilege then
    rejected := true;
  end;
  if not rejected then
    raise exception 'patient modified a protected notification field';
  end if;

  update public.incidents set status = 'resolved' where id = incident_a;
  get diagnostics changed = row_count;
  if changed <> 0 then
    raise exception 'patient updated incident status';
  end if;

  perform set_config('request.jwt.claim.role', 'service_role', true);
  rejected := false;
  begin
    insert into public.incidents (reporter_id, type, location_id)
    values (patient_a, 'other', location_id);
  exception when insufficient_privilege then
    rejected := true;
  end;
  if not rejected then
    raise exception 'authenticated client inserted an incident outside the reporting RPC';
  end if;
end;
$patient_tests$;$$, 'Assertion group: patient_tests');

set local search_path = rls_security_evil, public, extensions;
select extensions.lives_ok($$do $search_path_test$
begin
  if public.current_role() <> 'patient' then
    raise exception 'current_role resolved hostile profiles table';
  end if;
  if (
    select prosecdef
    from pg_proc
    where oid = 'public.current_role()'::regprocedure
  ) is distinct from true then
    raise exception 'current_role is not SECURITY DEFINER';
  end if;
  if (
    select provolatile
    from pg_proc
    where oid = 'public.current_role()'::regprocedure
  ) <> 's' then
    raise exception 'current_role is not STABLE';
  end if;
  if not exists (
    select 1
    from pg_proc
    where oid = 'public.current_role()'::regprocedure
      and proconfig @> array['search_path=public, pg_temp']
  ) then
    raise exception 'current_role has no fixed search_path';
  end if;
  if (
    select pronargs
    from pg_proc
    where oid = 'public.current_role()'::regprocedure
  ) <> 0 then
    raise exception 'current_role accepts caller-supplied identity';
  end if;
end;
$search_path_test$;$$, 'Assertion group: search_path_test');

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', current_setting('campuscare.sec.responder_a'), true);
select set_config(
  'request.jwt.claims',
  jsonb_build_object('sub', current_setting('campuscare.sec.responder_a'), 'role', 'authenticated')::text,
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select extensions.lives_ok($$do $responder_a_tests$
declare
  incident_a uuid := current_setting('campuscare.sec.incident_a')::uuid;
  incident_b uuid := current_setting('campuscare.sec.incident_b')::uuid;
  patient_a uuid := current_setting('campuscare.sec.patient_a')::uuid;
  patient_b uuid := current_setting('campuscare.sec.patient_b')::uuid;
  changed integer;
  rejected boolean;
begin
  if public.current_role() <> 'responder' then
    raise exception 'Responder A role helper mismatch';
  end if;
  if (select count(*) from public.incidents where id = incident_a) <> 1
    or (select count(*) from public.incidents where id = incident_b) <> 0
  then
    raise exception 'assigned responder incident scope failed';
  end if;
  if (select count(*) from public.profile_directory where id = patient_a) <> 1
    or (select count(*) from public.profile_directory where id = patient_b) <> 0
  then
    raise exception 'responder profile directory exposed unrelated patient';
  end if;

  update public.incidents set status = 'acknowledged' where id = incident_a;
  get diagnostics changed = row_count;
  if changed <> 1 then
    raise exception 'assigned responder could not update own incident status';
  end if;

  rejected := false;
  begin
    update public.incidents set short_note = 'unauthorized protected field' where id = incident_a;
  exception when insufficient_privilege then
    rejected := true;
  end;
  if not rejected then
    raise exception 'responder modified protected incident field';
  end if;

  update public.incidents set status = 'resolved' where id = incident_b;
  get diagnostics changed = row_count;
  if changed <> 0 then
    raise exception 'unassigned responder updated another responder incident';
  end if;

  if (select count(*) from public.incident_events where incident_id = incident_a) <> 1 then
    raise exception 'parent incident event access failed';
  end if;
end;
$responder_a_tests$;$$, 'Assertion group: responder_a_tests');

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', current_setting('campuscare.sec.responder_b'), true);
select set_config(
  'request.jwt.claims',
  jsonb_build_object('sub', current_setting('campuscare.sec.responder_b'), 'role', 'authenticated')::text,
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select extensions.lives_ok($$do $responder_b_tests$
begin
  if (select count(*) from public.incidents where id = current_setting('campuscare.sec.incident_a')::uuid) <> 0 then
    raise exception 'unrelated responder read another incident';
  end if;
  if (select count(*) from public.incidents where id = current_setting('campuscare.sec.incident_b')::uuid) <> 1 then
    raise exception 'responder cannot read own incident';
  end if;
end;
$responder_b_tests$;$$, 'Assertion group: responder_b_tests');

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', current_setting('campuscare.sec.desk'), true);
select set_config(
  'request.jwt.claims',
  jsonb_build_object('sub', current_setting('campuscare.sec.desk'), 'role', 'authenticated')::text,
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select extensions.lives_ok($$do $desk_tests$
begin
  if public.current_role() <> 'opd_desk' then
    raise exception 'OPD desk role helper mismatch';
  end if;
  if (select count(*) from public.appointments where id = current_setting('campuscare.sec.appt_today')::uuid) <> 1 then
    raise exception 'OPD desk cannot see today appointment';
  end if;
  if (select count(*) from public.appointments where id = current_setting('campuscare.sec.appt_yesterday')::uuid) <> 0 then
    raise exception 'OPD desk read appointment outside today scope';
  end if;
  if (select count(*) from public.profile_directory where id = current_setting('campuscare.sec.patient_a')::uuid) <> 1 then
    raise exception 'OPD desk cannot see patient basics for current-day appointment';
  end if;
  if (select count(*) from public.profile_directory where id = current_setting('campuscare.sec.patient_b')::uuid) <> 0 then
    raise exception 'OPD desk profile directory exposed out-of-scope patient';
  end if;
end;
$desk_tests$;$$, 'Assertion group: desk_tests');

reset role;
set local role anon;
select set_config('request.jwt.claim.sub', '', true);
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select set_config('request.jwt.claim.role', 'anon', true);

select extensions.lives_ok($$do $anon_tests$
declare
  exposed_columns text[];
begin
  select array_agg(column_name::text order by ordinal_position)
  into exposed_columns
  from information_schema.columns
  where table_schema = 'public'
    and table_name = 'queue_board';
  if exposed_columns is distinct from array['token_number', 'status', 'officer_room'] then
    raise exception 'queue_board exposed unexpected columns: %', exposed_columns;
  end if;
  if (select count(*) from public.queue_board where token_number = 731 and officer_room = 'Room S1') <> 1 then
    raise exception 'anon cannot read current-day queue board row';
  end if;
end;
$anon_tests$;$$, 'Assertion group: anon_tests');

reset role;
select extensions.lives_ok($$do $catalog_tests$
begin
  if (
    select count(*)
    from pg_class as relation
    join pg_namespace as schema on schema.oid = relation.relnamespace
    where schema.nspname = 'public'
      and relation.relkind in ('r', 'p')
      and relation.relrowsecurity
  ) <> (
    select count(*)
    from pg_class as relation
    join pg_namespace as schema on schema.oid = relation.relnamespace
    where schema.nspname = 'public'
      and relation.relkind in ('r', 'p')
  ) then
    raise exception 'not every public base table has RLS enabled';
  end if;

  if exists (
    select 1
    from pg_class as relation
    join pg_namespace as schema on schema.oid = relation.relnamespace
    where schema.nspname = 'public'
      and relation.relkind = 'v'
      and coalesce(relation.reloptions, '{}') @> array['security_invoker=true']
  ) then
    raise exception 'view security-invoker configuration differs from reviewed definer views';
  end if;

  if has_table_privilege('authenticated', 'public.audit_logs', 'INSERT')
    or has_table_privilege('authenticated', 'public.incidents', 'INSERT')
    or has_table_privilege('authenticated', 'public.incident_events', 'INSERT')
    or has_column_privilege('authenticated', 'public.notifications', 'title', 'UPDATE')
    or has_column_privilege('authenticated', 'public.incidents', 'short_note', 'UPDATE')
    or not has_column_privilege('authenticated', 'public.notifications', 'read_at', 'UPDATE')
  then
    raise exception 'authenticated table/column grants exceed intended policy';
  end if;
end;
$catalog_tests$;$$, 'Assertion group: catalog_tests');

select * from extensions.finish();
rollback;

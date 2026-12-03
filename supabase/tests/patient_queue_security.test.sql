create extension if not exists pgtap with schema extensions;

begin;
select extensions.plan(6);
select extensions.lives_ok($$do $setup$
declare
  patient_a uuid := gen_random_uuid();
  patient_b uuid := gen_random_uuid();
  patient_empty uuid := gen_random_uuid();
  officer_user uuid := gen_random_uuid();
  desk_user uuid := gen_random_uuid();
  responder_user uuid := gen_random_uuid();
  admin_user uuid := gen_random_uuid();
  officer_id uuid := gen_random_uuid();
  department_id uuid := gen_random_uuid();
begin
  perform set_config('campuscare.queue.patient_a', patient_a::text, true);
  perform set_config('campuscare.queue.patient_b', patient_b::text, true);
  perform set_config('campuscare.queue.patient_empty', patient_empty::text, true);
  perform set_config('campuscare.queue.officer', officer_user::text, true);
  perform set_config('campuscare.queue.desk', desk_user::text, true);
  perform set_config('campuscare.queue.responder', responder_user::text, true);
  perform set_config('campuscare.queue.admin', admin_user::text, true);
  perform set_config('campuscare.queue.officer_profile', officer_id::text, true);
  perform set_config('campuscare.queue.department', department_id::text, true);

  insert into auth.users (
    id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  )
  values
    (patient_a, 'authenticated', 'authenticated', patient_a::text || '@queue-test.invalid', '', now(),
      '{"provider":"email","providers":["email"]}', '{"full_name":"Queue Patient A"}', now(), now()),
    (patient_b, 'authenticated', 'authenticated', patient_b::text || '@queue-test.invalid', '', now(),
      '{"provider":"email","providers":["email"]}', '{"full_name":"Queue Patient B"}', now(), now()),
    (patient_empty, 'authenticated', 'authenticated', patient_empty::text || '@queue-test.invalid', '', now(),
      '{"provider":"email","providers":["email"]}', '{"full_name":"Queue Patient Empty"}', now(), now()),
    (officer_user, 'authenticated', 'authenticated', officer_user::text || '@queue-test.invalid', '', now(),
      '{"provider":"email","providers":["email"]}', '{"full_name":"Dr. Kavya Rao"}', now(), now()),
    (desk_user, 'authenticated', 'authenticated', desk_user::text || '@queue-test.invalid', '', now(),
      '{"provider":"email","providers":["email"]}', '{"full_name":"Queue Desk User"}', now(), now()),
    (responder_user, 'authenticated', 'authenticated', responder_user::text || '@queue-test.invalid', '', now(),
      '{"provider":"email","providers":["email"]}', '{"full_name":"Queue Responder"}', now(), now()),
    (admin_user, 'authenticated', 'authenticated', admin_user::text || '@queue-test.invalid', '', now(),
      '{"provider":"email","providers":["email"]}', '{"full_name":"Queue Admin"}', now(), now());

  update public.profiles set role = 'medical_officer' where id = officer_user;
  update public.profiles set role = 'opd_desk' where id = desk_user;
  update public.profiles set role = 'responder' where id = responder_user;
  update public.profiles set role = 'admin' where id = admin_user;

  insert into public.departments (id, name)
  values (department_id, 'Patient Queue Test Department');

  insert into public.officer_profiles (
    id, profile_id, department_id, designation, room_label
  )
  values (
    officer_id,
    officer_user,
    department_id,
    'Campus Medical Officer',
    'Health Centre Room 4'
  );

  insert into public.opd_queue_entries (
    patient_id, officer_id, queue_date, token_number, queue_order, status,
    checked_in_at, called_at
  )
  values
    (
      patient_a,
      officer_id,
      (timezone('Asia/Kolkata', now()))::date,
      41,
      1,
      'called',
      now() - interval '10 minutes',
      now() - interval '2 minutes'
    ),
    (
      patient_b,
      officer_id,
      (timezone('Asia/Kolkata', now()))::date,
      42,
      2,
      'waiting',
      null,
      null
    );
end;
$setup$;$$, 'Assertion group: setup');

set local role anon;
select set_config('request.jwt.claim.sub', '', true);
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select set_config('request.jwt.claim.role', 'anon', true);

select extensions.lives_ok($$do $anon_test$
declare
  rejected boolean := false;
begin
  if has_function_privilege(
    'anon',
    'public.get_patient_queue_entries()',
    'EXECUTE'
  ) then
    raise exception 'Anonymous role can execute get_patient_queue_entries';
  end if;

  begin
    perform * from public.get_patient_queue_entries();
  exception when insufficient_privilege then
    rejected := true;
  end;

  if not rejected then
    raise exception 'Anonymous queue RPC call was not denied';
  end if;
end;
$anon_test$;$$, 'Assertion group: anon_test');

reset role;
set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  current_setting('campuscare.queue.patient_a'),
  true
);
select set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub', current_setting('campuscare.queue.patient_a'),
    'role', 'authenticated'
  )::text,
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select extensions.lives_ok($$do $patient_a_test$
declare
  queue_row record;
  queue_json jsonb;
  dashboard_row record;
begin
  if public.current_role() <> 'patient' then
    raise exception 'Test setup did not establish Patient A role';
  end if;

  select * into queue_row
  from public.get_patient_queue_entries();

  if queue_row.token_number <> 41
    or queue_row.status <> 'called'
    or queue_row.department <> 'Patient Queue Test Department'
    or queue_row.room_location <> 'Health Centre Room 4'
    or queue_row.officer_display_name <> 'Dr. Kavya Rao'
  then
    raise exception 'Patient A did not receive the expected own queue data';
  end if;

  select * into dashboard_row
  from public.get_patient_dashboard_queue();

  if dashboard_row.token_number <> 41
    or dashboard_row.status <> 'called'
    or dashboard_row.queue_position <> 0
    or dashboard_row.estimated_wait_minutes is not null
    or dashboard_row.officer_display_name <> 'Dr. Kavya Rao'
  then
    raise exception 'Dashboard queue RPC did not return the expected active queue summary';
  end if;

  if (select count(*) from public.get_patient_dashboard_queue()) <> 1 then
    raise exception 'Dashboard queue RPC returned data outside Patient A scope';
  end if;

  select to_jsonb(queue_row) into queue_json;
  if queue_json ? 'patient_id'
    or queue_json ? 'email'
    or queue_json ? 'phone'
    or queue_json ? 'profile_id'
  then
    raise exception 'Queue RPC exposed unrelated profile fields';
  end if;

  if (select count(*) from public.get_patient_queue_entries()) <> 1 then
    raise exception 'Patient A queue RPC did not isolate Patient A entry';
  end if;

  if exists (
    select 1
    from public.get_patient_queue_entries()
    where token_number = 42
  ) then
    raise exception 'Patient A retrieved Patient B queue entry';
  end if;

  if (select count(*) from public.profiles
      where id = current_setting('campuscare.queue.patient_b')::uuid) <> 0
  then
    raise exception 'Existing patient profile RLS restriction changed';
  end if;
end;
$patient_a_test$;$$, 'Assertion group: patient_a_test');

reset role;
set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  current_setting('campuscare.queue.patient_empty'),
  true
);
select set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub', current_setting('campuscare.queue.patient_empty'),
    'role', 'authenticated'
  )::text,
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select extensions.lives_ok($$do $patient_empty_test$
begin
  if (select count(*) from public.get_patient_queue_entries()) <> 0 then
    raise exception 'Patient with no queue entries received another patient data';
  end if;

  if (select count(*) from public.get_patient_dashboard_queue()) <> 0 then
    raise exception 'Dashboard queue RPC returned data for a patient with no active entry';
  end if;
end;
$patient_empty_test$;$$, 'Assertion group: patient_empty_test');

reset role;
set local role authenticated;
select extensions.lives_ok($$do $non_patient_test$
declare
  role_name text;
  identity_id uuid;
  rejected boolean;
begin
  foreach role_name in array array[
    'campuscare.queue.officer',
    'campuscare.queue.desk',
    'campuscare.queue.responder',
    'campuscare.queue.admin'
  ]
  loop
    identity_id := current_setting(role_name)::uuid;
    perform set_config('request.jwt.claim.sub', identity_id::text, true);
    perform set_config(
      'request.jwt.claims',
      jsonb_build_object('sub', identity_id, 'role', 'authenticated')::text,
      true
    );
    perform set_config('request.jwt.claim.role', 'authenticated', true);

    rejected := false;
    begin
      perform * from public.get_patient_queue_entries();
    exception when others then
      rejected := sqlerrm = 'Patient role required';
    end;

    if not rejected then
      raise exception 'Non-patient role % retrieved patient queue information', role_name;
    end if;

    rejected := false;
    begin
      perform * from public.get_patient_dashboard_queue();
    exception when others then
      rejected := sqlerrm = 'Patient role required';
    end;

    if not rejected then
      raise exception 'Non-patient role % retrieved dashboard queue information', role_name;
    end if;
  end loop;
end;
$non_patient_test$;$$, 'Assertion group: non_patient_test');

reset role;
select extensions.lives_ok($$do $catalog_test$
begin
  if not has_function_privilege(
    'authenticated',
    'public.get_patient_queue_entries()',
    'EXECUTE'
  ) then
    raise exception 'Authenticated role cannot execute queue RPC';
  end if;

  if not has_function_privilege(
    'authenticated',
    'public.get_patient_dashboard_queue()',
    'EXECUTE'
  ) then
    raise exception 'Authenticated role cannot execute dashboard queue RPC';
  end if;

  if has_function_privilege(
    'anon',
    'public.get_patient_queue_entries()',
    'EXECUTE'
  ) then
    raise exception 'Anonymous role can execute queue RPC';
  end if;

  if has_function_privilege(
    'anon',
    'public.get_patient_dashboard_queue()',
    'EXECUTE'
  ) then
    raise exception 'Anonymous role can execute dashboard queue RPC';
  end if;

  if exists (
    select 1
    from pg_proc as p
    cross join lateral aclexplode(
      coalesce(p.proacl, acldefault('f', p.proowner))
    ) as acl_entry
    where p.oid = 'public.get_patient_queue_entries()'::regprocedure
      and acl_entry.grantee = 0
      and acl_entry.privilege_type = 'EXECUTE'
  ) then
    raise exception 'PUBLIC can execute queue RPC';
  end if;

  if (
    select prosecdef
    from pg_proc
    where oid = 'public.get_patient_queue_entries()'::regprocedure
  ) is distinct from true then
    raise exception 'Queue RPC is not SECURITY DEFINER';
  end if;

  if (
    select proconfig
    from pg_proc
    where oid = 'public.get_patient_queue_entries()'::regprocedure
  ) is distinct from array['search_path=public, pg_temp'] then
    raise exception 'Queue RPC does not use the fixed search_path';
  end if;

  if (
    select prosecdef
    from pg_proc
    where oid = 'public.get_patient_dashboard_queue()'::regprocedure
  ) is distinct from true then
    raise exception 'Dashboard queue RPC is not SECURITY DEFINER';
  end if;

  if (
    select proconfig
    from pg_proc
    where oid = 'public.get_patient_dashboard_queue()'::regprocedure
  ) is distinct from array['search_path=public, pg_temp'] then
    raise exception 'Dashboard queue RPC does not use the fixed search_path';
  end if;

  if (
    select pronargs
    from pg_proc
    where oid = 'public.get_patient_dashboard_queue()'::regprocedure
  ) <> 0 then
    raise exception 'Dashboard queue RPC accepts caller-supplied arguments';
  end if;

  if (
    select pronargs
    from pg_proc
    where oid = 'public.get_patient_queue_entries()'::regprocedure
  ) <> 0 then
    raise exception 'Queue RPC accepts caller-supplied arguments';
  end if;
end;
$catalog_test$;$$, 'Assertion group: catalog_test');

select * from extensions.finish();
rollback;

create extension if not exists pgtap with schema extensions;

begin;
select extensions.plan(5);

select extensions.lives_ok($$do $setup$
declare
  admin_id uuid := gen_random_uuid();
  responder_id uuid := gen_random_uuid();
  patient_id uuid;
  location_id uuid;
begin
  perform set_config('campuscare.demo_sim.admin', admin_id::text, true);
  perform set_config('campuscare.demo_sim.responder', responder_id::text, true);
  perform set_config('campuscare.demo_sim.key', gen_random_uuid()::text, true);
  perform set_config('campuscare.demo_sim.retry_key', gen_random_uuid()::text, true);

  select profile.id
  into patient_id
  from public.profiles as profile
  where profile.email = 'patient99@campuscare.test'
    and profile.role = 'patient'
    and profile.active
  limit 1;

  if patient_id is null then
    patient_id := gen_random_uuid();
    insert into auth.users (
      id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at
    )
    values (
      patient_id,
      'authenticated',
      'authenticated',
      'patient99@campuscare.test',
      '',
      now(),
      '{"provider":"email","providers":["email"]}',
      '{"full_name":"Mira Desai"}',
      now(),
      now()
    );
  end if;
  perform set_config('campuscare.demo_sim.patient', patient_id::text, true);

  insert into auth.users (
    id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  )
  values
    (
      admin_id,
      'authenticated',
      'authenticated',
      admin_id::text || '@demo-simulation.invalid',
      '',
      now(),
      '{"provider":"email","providers":["email"]}',
      '{"full_name":"Aarav Kulkarni"}',
      now(),
      now()
    ),
    (
      responder_id,
      'authenticated',
      'authenticated',
      responder_id::text || '@demo-simulation.invalid',
      '',
      now(),
      '{"provider":"email","providers":["email"]}',
      '{"full_name":"Riya Shah","phone":"+919876543210"}',
      now(),
      now()
    );

  update public.profiles set role = 'admin' where id = admin_id;
  update public.profiles set role = 'responder' where id = responder_id;

  select location.id
  into location_id
  from public.campus_locations as location
  where location.name = 'Sports Complex'
  limit 1;

  if location_id is null then
    raise exception 'Seeded Sports Complex location is missing';
  end if;

  update public.responder_duty
  set
    shift_start = clock_timestamp() - interval '2 hours',
    shift_end = clock_timestamp() - interval '1 minute'
  where shift_start <= clock_timestamp()
    and shift_end > clock_timestamp();

  insert into public.responder_duty (
    responder_id, shift_start, shift_end, priority_order
  )
  values (
    responder_id,
    clock_timestamp() - interval '1 minute',
    clock_timestamp() + interval '1 hour',
    1
  );
end;
$setup$;$$, 'Setup the admin, demo patient, responder and local duty roster');

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  current_setting('campuscare.demo_sim.admin'),
  true
);
select set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub', current_setting('campuscare.demo_sim.admin'),
    'role', 'authenticated'
  )::text,
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select extensions.lives_ok($$do $admin_simulation_test$
declare
  first_result record;
  retry_result record;
begin
  select * into first_result
  from public.simulate_admin_incident(
    current_setting('campuscare.demo_sim.key')::uuid
  );

  if first_result.incident_id is null
    or first_result.assigned_to is distinct from current_setting('campuscare.demo_sim.responder')::uuid
    or first_result.escalation_level <> 0
    or not exists (
      select 1
      from public.incidents as incident
      where incident.id = first_result.incident_id
        and incident.is_simulated
        and exists (
          select 1
          from public.profiles as reporter
          where reporter.id = incident.reporter_id
            and reporter.role = 'patient'
            and reporter.active
            and reporter.email ~ '^patient[0-9]{2}@campuscare[.]test$'
        )
        and incident.status = 'reported'
        and incident.location_id = (
          select location.id
          from public.campus_locations as location
          where location.name = 'Sports Complex'
        )
    )
  then
    raise exception 'Admin simulation did not create an assigned demo incident';
  end if;

  if not exists (
    select 1
    from public.incident_events as event
    where event.incident_id = first_result.incident_id
      and event.actor_id = auth.uid()
      and event.event_type = 'simulation_created'
  ) then
    raise exception 'Simulation creation event was not recorded';
  end if;

  select * into retry_result
  from public.simulate_admin_incident(
    current_setting('campuscare.demo_sim.key')::uuid
  );

  if retry_result.incident_id <> first_result.incident_id
    or (
      select count(*)
      from public.incidents
      where is_simulated
        and submission_key = current_setting('campuscare.demo_sim.key')::uuid
    ) <> 1
  then
    raise exception 'Retrying the same simulation key created duplicate records';
  end if;

  perform set_config(
    'campuscare.demo_sim.incident',
    first_result.incident_id::text,
    true
  );
  perform set_config(
    'campuscare.demo_sim.patient',
    (
      select incident.reporter_id::text
      from public.incidents as incident
      where incident.id = first_result.incident_id
    ),
    true
  );
end;
$admin_simulation_test$;$$, 'Admin creates, notifies, and idempotently retries simulation');

reset role;
set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  current_setting('campuscare.demo_sim.patient'),
  true
);
select set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub', current_setting('campuscare.demo_sim.patient'),
    'role', 'authenticated'
  )::text,
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select extensions.lives_ok($$do $patient_denial_and_detail_test$
declare
  summary_row record;
  denied boolean := false;
begin
  begin
    perform *
    from public.simulate_admin_incident(
      current_setting('campuscare.demo_sim.retry_key')::uuid
    );
  exception when insufficient_privilege then
    denied := sqlerrm = 'Administrator role required';
  end;
  if not denied then
    raise exception 'Patient was allowed to invoke admin incident simulation';
  end if;

  select * into summary_row
  from public.get_patient_incident_summary(
    current_setting('campuscare.demo_sim.incident')::uuid
  );
  if not summary_row.is_simulated then
    raise exception 'Patient incident detail did not identify simulation';
  end if;
end;
$patient_denial_and_detail_test$;$$, 'Patients cannot simulate; own incident detail is labelled');

reset role;
set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  current_setting('campuscare.demo_sim.responder'),
  true
);
select set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub', current_setting('campuscare.demo_sim.responder'),
    'role', 'authenticated'
  )::text,
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select extensions.lives_ok($$do $responder_privacy_test$
declare
  responder_row record;
  notification_count integer;
begin
  select * into responder_row
  from public.get_responder_incidents(
    false,
    current_setting('campuscare.demo_sim.incident')::uuid
  );

  if not responder_row.is_simulated
    or responder_row.reporter_name is not null
    or responder_row.reporter_phone is not null
  then
    raise exception 'Responder incident result exposed simulated reporter identity';
  end if;

  select count(*)
  into notification_count
  from public.notifications as notification
  where notification.user_id = auth.uid()
    and notification.type = 'incident_reported'
    and notification.title = 'Simulated campus incident assigned'
    and notification.link = '/emergency/' ||
      current_setting('campuscare.demo_sim.incident');
  if notification_count <> 1 then
    raise exception 'Simulation responder notification was not created exactly once with its incident link';
  end if;
end;
$responder_privacy_test$;$$, 'Responder incident view labels simulation and suppresses reporter identity');

reset role;
select extensions.lives_ok($$do $simulation_privilege_test$
begin
  if has_function_privilege(
    'authenticated',
    'public.create_incident_for_reporter(uuid,boolean,text,uuid,text,text,double precision,double precision,uuid)',
    'EXECUTE'
  ) then
    raise exception 'Authenticated users can invoke the private incident creation helper';
  end if;
  if has_function_privilege(
    'anon',
    'public.simulate_admin_incident(uuid)',
    'EXECUTE'
  ) then
    raise exception 'Anonymous users can invoke admin incident simulation';
  end if;
  if not has_function_privilege(
    'authenticated',
    'public.simulate_admin_incident(uuid)',
    'EXECUTE'
  ) then
    raise exception 'Authenticated role cannot reach the server-checked admin RPC';
  end if;
end;
$simulation_privilege_test$;$$, 'Simulation helper is private and public RPC is authenticated-only');

select * from extensions.finish();
rollback;

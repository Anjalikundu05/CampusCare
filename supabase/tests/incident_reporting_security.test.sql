create extension if not exists pgtap with schema extensions;

begin;
select extensions.plan(9);
-- The rate-limit behavior is covered in its own focused test file.
do $rate_limit_isolation$
begin
  if exists (
    select 1
    from pg_trigger
    where tgrelid = 'public.incidents'::regclass
      and tgname = 'incidents_patient_submission_rate_limit'
      and not tgisinternal
  ) then
    execute 'alter table public.incidents disable trigger incidents_patient_submission_rate_limit';
  end if;
end;
$rate_limit_isolation$;

select extensions.lives_ok($$do $setup$
declare
  patient_a uuid := gen_random_uuid();
  patient_b uuid := gen_random_uuid();
  responder_first uuid := gen_random_uuid();
  responder_second uuid := gen_random_uuid();
  admin_user uuid := gen_random_uuid();
  officer_user uuid := gen_random_uuid();
  location_id uuid := gen_random_uuid();
begin
  perform set_config('campuscare.incident.patient_a', patient_a::text, true);
  perform set_config('campuscare.incident.patient_b', patient_b::text, true);
  perform set_config('campuscare.incident.responder_first', responder_first::text, true);
  perform set_config('campuscare.incident.responder_second', responder_second::text, true);
  perform set_config('campuscare.incident.admin', admin_user::text, true);
  perform set_config('campuscare.incident.officer', officer_user::text, true);
  perform set_config('campuscare.incident.location', location_id::text, true);
  perform set_config('campuscare.incident.key_one', gen_random_uuid()::text, true);
  perform set_config('campuscare.incident.key_two', gen_random_uuid()::text, true);
  perform set_config('campuscare.incident.key_three', gen_random_uuid()::text, true);
  perform set_config('campuscare.incident.key_four', gen_random_uuid()::text, true);
  perform set_config('campuscare.incident.key_fallback', gen_random_uuid()::text, true);

  insert into auth.users (
    id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  )
  values
    (patient_a, 'authenticated', 'authenticated', patient_a::text || '@incident-test.invalid', '', now(),
      '{"provider":"email","providers":["email"]}', '{"full_name":"Isha Nair"}', now(), now()),
    (patient_b, 'authenticated', 'authenticated', patient_b::text || '@incident-test.invalid', '', now(),
      '{"provider":"email","providers":["email"]}', '{"full_name":"Arjun Rao"}', now(), now()),
    (responder_first, 'authenticated', 'authenticated', responder_first::text || '@incident-test.invalid', '', now(),
      '{"provider":"email","providers":["email"]}', '{"full_name":"Riya Shah"}', now(), now()),
    (responder_second, 'authenticated', 'authenticated', responder_second::text || '@incident-test.invalid', '', now(),
      '{"provider":"email","providers":["email"]}', '{"full_name":"Dev Menon"}', now(), now()),
    (admin_user, 'authenticated', 'authenticated', admin_user::text || '@incident-test.invalid', '', now(),
      '{"provider":"email","providers":["email"]}', '{"full_name":"Aarav Kulkarni"}', now(), now()),
    (officer_user, 'authenticated', 'authenticated', officer_user::text || '@incident-test.invalid', '', now(),
      '{"provider":"email","providers":["email"]}', '{"full_name":"Dr. Meera Iyer"}', now(), now());

  update public.profiles set role = 'responder' where id in (responder_first, responder_second);
  update public.profiles set role = 'admin' where id = admin_user;
  update public.profiles set role = 'medical_officer' where id = officer_user;
  update public.profiles
  set active = false
  where role = 'admin'
    and id <> admin_user;

  update public.responder_duty
  set
    shift_start = clock_timestamp() - interval '2 hours',
    shift_end = clock_timestamp() - interval '1 minute'
  where shift_start <= clock_timestamp()
    and shift_end > clock_timestamp();

  insert into public.campus_locations (id, name, zone)
  values (location_id, 'Incident Reporting Test Location', 'Test Campus Zone');

  insert into public.responder_duty (
    responder_id, shift_start, shift_end, priority_order
  )
  values
    (responder_first, clock_timestamp() - interval '1 hour', clock_timestamp() + interval '1 hour', 2),
    (responder_second, clock_timestamp() - interval '1 hour', clock_timestamp() + interval '1 hour', 1);
end;
$setup$;$$, 'Assertion group: setup');

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  current_setting('campuscare.incident.patient_a'),
  true
);
select set_config(
  'request.jwt.claims',
  jsonb_build_object('sub', current_setting('campuscare.incident.patient_a'), 'role', 'authenticated')::text,
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select extensions.lives_ok($$do $patient_reporting_tests$
declare
  location_id uuid := current_setting('campuscare.incident.location')::uuid;
  first_key uuid := current_setting('campuscare.incident.key_one')::uuid;
  first_report record;
  repeated_report record;
  summary_row record;
  rejected boolean;
  notification_count integer;
begin
  if public.current_role() <> 'patient' then
    raise exception 'Test setup did not establish a patient role';
  end if;

  rejected := false;
  begin
    perform * from public.report_patient_incident(
      'medical', null, null, null, null, null, first_key
    );
  exception when others then
    rejected := sqlerrm = 'Location is required';
  end;
  if not rejected then
    raise exception 'Missing campus location was not rejected';
  end if;

  rejected := false;
  begin
    perform * from public.report_patient_incident(
      'diagnosis', location_id, null, null, null, null, first_key
    );
  exception when others then
    rejected := sqlerrm = 'Unsupported incident type';
  end;
  if not rejected then
    raise exception 'Unsupported incident type was not rejected';
  end if;

  select * into first_report
  from public.report_patient_incident(
    'medical',
    location_id,
    'Near the north entrance',
    'Please send campus support',
    28.6139,
    77.2090,
    first_key
  );

  if first_report.incident_id is null
    or first_report.reported_at is null
    or first_report.assigned_to is distinct from current_setting('campuscare.incident.responder_second')::uuid
    or first_report.escalation_level <> 0
  then
    raise exception 'Incident was not timestamped and assigned by responder priority';
  end if;

  select * into summary_row
  from public.get_patient_incident_summary(first_report.incident_id);

  if summary_row.assigned_first_name is distinct from 'Dev'
    or summary_row.location_name is distinct from 'Incident Reporting Test Location'
  then
    raise exception 'Authorized incident summary did not return the limited responder/location details';
  end if;

  select * into repeated_report
  from public.report_patient_incident(
    'medical', location_id, null, null, null, null, first_key
  );

  if repeated_report.incident_id <> first_report.incident_id
    or (
      select count(*)
      from public.incidents
      where reporter_id = auth.uid()
        and submission_key = first_key
    ) <> 1
  then
    raise exception 'Repeated submission key created a duplicate incident';
  end if;

  perform * from public.report_patient_incident(
    'injury',
    location_id,
    null,
    null,
    null,
    null,
    current_setting('campuscare.incident.key_two')::uuid
  );
  perform * from public.report_patient_incident(
    'other',
    location_id,
    null,
    null,
    null,
    null,
    current_setting('campuscare.incident.key_three')::uuid
  );

  rejected := false;
  begin
    perform * from public.report_patient_incident(
      'other',
      location_id,
      null,
      null,
      null,
      null,
      current_setting('campuscare.incident.key_four')::uuid
    );
  exception when others then
    rejected := sqlerrm = 'Open incident limit reached';
  end;
  if not rejected then
    raise exception 'Fourth open incident was not rejected';
  end if;

  select * into repeated_report
  from public.report_patient_incident(
    'medical', location_id, null, null, null, null, first_key
  );
  if repeated_report.incident_id <> first_report.incident_id then
    raise exception 'Idempotent retry failed after the patient reached the open-incident limit';
  end if;

  if (
    select count(*)
    from public.incidents
    where reporter_id = auth.uid()
      and status not in ('resolved', 'cancelled')
  ) <> 3 then
    raise exception 'Open incident limit test did not preserve exactly three incidents';
  end if;

  select count(*)
  into notification_count
  from public.notifications
  where user_id = current_setting('campuscare.incident.responder_second')::uuid
    and type = 'incident_reported';
  if notification_count <> 0 then
    raise exception 'Patient read notifications owned by the responder';
  end if;

  perform public.cancel_patient_incident(first_report.incident_id);

  if not exists (
    select 1
    from public.incidents
    where id = first_report.incident_id
      and reporter_id = auth.uid()
      and status = 'cancelled'
      and resolution_category = 'false_alarm'
  ) then
    raise exception 'Patient false-alarm cancellation did not mark the own report as cancelled';
  end if;

  if not exists (
    select 1
    from public.incident_events
    where incident_id = first_report.incident_id
      and event_type = 'status_changed'
      and from_status = 'reported'
      and to_status = 'cancelled'
  ) then
    raise exception 'Patient false-alarm cancellation did not append its status event';
  end if;

  rejected := false;
  begin
    perform public.cancel_patient_incident(first_report.incident_id);
  exception when others then
    rejected := sqlerrm = 'Incident is no longer eligible for cancellation';
  end;
  if not rejected then
    raise exception 'A cancelled incident was allowed to be cancelled a second time';
  end if;
end;
$patient_reporting_tests$;$$, 'Assertion group: patient_reporting_tests');

reset role;
set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  current_setting('campuscare.incident.responder_second'),
  true
);
select set_config(
  'request.jwt.claims',
  jsonb_build_object('sub', current_setting('campuscare.incident.responder_second'), 'role', 'authenticated')::text,
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select extensions.lives_ok($$do $acknowledge_before_cancel_test$
declare
  incident_id uuid;
begin
  if (
    select count(*)
    from public.notifications
    where user_id = auth.uid()
      and type = 'incident_reported'
  ) <> 3 then
    raise exception 'Responder cannot read all three notifications assigned to them';
  end if;

  select incident.id
  into incident_id
  from public.incidents as incident
  where incident.reporter_id = current_setting('campuscare.incident.patient_a')::uuid
    and incident.type = 'injury'
    and incident.status = 'reported'
    and incident.assigned_to = auth.uid();

  if incident_id is null then
    raise exception 'Expected an assigned unacknowledged incident for cancellation-boundary test';
  end if;

  perform public.update_responder_incident_status(
    incident_id,
    'acknowledged',
    null,
    null
  );
end;
$acknowledge_before_cancel_test$;$$, 'Assertion group: acknowledge_before_cancel_test');

reset role;
set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  current_setting('campuscare.incident.patient_a'),
  true
);
select set_config(
  'request.jwt.claims',
  jsonb_build_object('sub', current_setting('campuscare.incident.patient_a'), 'role', 'authenticated')::text,
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select extensions.lives_ok($$do $cancel_after_acknowledgement_test$
declare
  incident_id uuid;
  rejected boolean := false;
begin
  select id
  into incident_id
  from public.incidents
  where reporter_id = auth.uid()
    and type = 'injury'
    and status = 'acknowledged';

  begin
    perform public.cancel_patient_incident(incident_id);
  exception when others then
    rejected := sqlerrm = 'Incident is no longer eligible for cancellation';
  end;

  if not rejected then
    raise exception 'A responder-acknowledged report was allowed to be cancelled';
  end if;
end;
$cancel_after_acknowledgement_test$;$$, 'Assertion group: cancel_after_acknowledgement_test');

reset role;
set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  current_setting('campuscare.incident.officer'),
  true
);
select set_config(
  'request.jwt.claims',
  jsonb_build_object('sub', current_setting('campuscare.incident.officer'), 'role', 'authenticated')::text,
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select extensions.lives_ok($$do $unauthorized_role_test$
declare
  rejected boolean := false;
begin
  begin
    perform * from public.report_patient_incident(
      'medical',
      current_setting('campuscare.incident.location')::uuid,
      null,
      null,
      null,
      null,
      gen_random_uuid()
    );
  exception when others then
    rejected := sqlerrm = 'Patient role required';
  end;

  if not rejected then
    raise exception 'Medical officer was allowed to report through the patient RPC';
  end if;
end;
$unauthorized_role_test$;$$, 'Assertion group: unauthorized_role_test');

reset role;
update public.responder_duty
set shift_start = clock_timestamp() - interval '2 hours',
    shift_end = clock_timestamp() - interval '1 hour';

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  current_setting('campuscare.incident.patient_b'),
  true
);
select set_config(
  'request.jwt.claims',
  jsonb_build_object('sub', current_setting('campuscare.incident.patient_b'), 'role', 'authenticated')::text,
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select extensions.lives_ok($$do $admin_fallback_test$
declare
  fallback_report record;
begin
  select * into fallback_report
  from public.report_patient_incident(
    'fire_related',
    current_setting('campuscare.incident.location')::uuid,
    null,
    null,
    null,
    null,
    current_setting('campuscare.incident.key_fallback')::uuid
  );

  if fallback_report.assigned_to is distinct from current_setting('campuscare.incident.admin')::uuid
    or fallback_report.escalation_level <> 1
  then
    raise exception 'Off-duty report did not use the authorized admin fallback at escalation level one';
  end if;

  perform set_config(
    'campuscare.incident.patient_b_incident',
    fallback_report.incident_id::text,
    true
  );

  if (
    select count(*)
    from public.notifications
    where user_id = current_setting('campuscare.incident.admin')::uuid
      and type = 'incident_reported'
      and link = '/admin'
  ) <> 0 then
    raise exception 'Patient read the admin-owned fallback notification';
  end if;
end;
$admin_fallback_test$;$$, 'Assertion group: admin_fallback_test');

reset role;
set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  current_setting('campuscare.incident.admin'),
  true
);
select set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub',
    current_setting('campuscare.incident.admin'),
    'role',
    'authenticated'
  )::text,
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select extensions.lives_ok($$do $admin_notification_test$
begin
  if (
    select count(*)
    from public.notifications
    where user_id = auth.uid()
      and type = 'incident_reported'
      and link = '/emergency/' ||
        current_setting('campuscare.incident.patient_b_incident')
  ) <> 1 then
    raise exception 'Admin cannot read their own fallback notification';
  end if;
end;
$admin_notification_test$;$$, 'Assertion group: admin_notification_test');

reset role;
set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  current_setting('campuscare.incident.patient_a'),
  true
);
select set_config(
  'request.jwt.claims',
  jsonb_build_object('sub', current_setting('campuscare.incident.patient_a'), 'role', 'authenticated')::text,
  true
);

select extensions.lives_ok($$do $patient_isolation_test$
declare
  patient_b_incident uuid :=
    current_setting('campuscare.incident.patient_b_incident')::uuid;
  rejected boolean := false;
  notification_count integer;
begin
  if exists (
    select 1
    from public.incidents
    where id = patient_b_incident
  ) then
    raise exception 'Patient A read Patient B incident through table RLS';
  end if;

  rejected := false;
  begin
    perform public.cancel_patient_incident(patient_b_incident);
  exception when others then
    rejected := sqlerrm = 'Incident is unavailable to this patient';
  end;
  if not rejected then
    raise exception 'Patient A was able to cancel Patient B incident';
  end if;

  select count(*)
  into notification_count
  from public.notifications
  where user_id = current_setting('campuscare.incident.responder_second')::uuid
    and type = 'incident_reported';

  if notification_count <> 0 then
    raise exception 'Patient A read notifications owned by the responder';
  end if;
end;
$patient_isolation_test$;$$, 'Assertion group: patient_isolation_test');

reset role;
select extensions.lives_ok($$do $privilege_test$
begin
  if has_table_privilege('authenticated', 'public.incidents', 'INSERT') then
    raise exception 'Authenticated clients can bypass report validation with direct incident inserts';
  end if;
  if has_function_privilege(
    'anon',
    'public.report_patient_incident(text,uuid,text,text,double precision,double precision,uuid)',
    'EXECUTE'
  ) then
    raise exception 'Anonymous users can execute the patient incident reporting RPC';
  end if;
  if not has_function_privilege(
    'authenticated',
    'public.report_patient_incident(text,uuid,text,text,double precision,double precision,uuid)',
    'EXECUTE'
  ) then
    raise exception 'Authenticated users cannot execute the patient incident reporting RPC';
  end if;
end;
$privilege_test$;$$, 'Assertion group: privilege_test');

select * from extensions.finish();
rollback;

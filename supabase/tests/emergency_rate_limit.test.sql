create extension if not exists pgtap with schema extensions;

begin;
select extensions.plan(6);

select extensions.lives_ok($$do $setup$
declare
  patient_a uuid := gen_random_uuid();
  patient_b uuid := gen_random_uuid();
  admin_id uuid := gen_random_uuid();
  location_id uuid := gen_random_uuid();
begin
  perform set_config('campuscare.rate_limit.patient_a', patient_a::text, true);
  perform set_config('campuscare.rate_limit.patient_b', patient_b::text, true);
  perform set_config('campuscare.rate_limit.admin', admin_id::text, true);
  perform set_config('campuscare.rate_limit.location', location_id::text, true);

  insert into auth.users (
    id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  )
  values
    (patient_a, 'authenticated', 'authenticated',
      patient_a::text || '@emergency-rate-limit.invalid', '', now(),
      '{"provider":"email","providers":["email"]}', '{"full_name":"Isha Nair"}', now(), now()),
    (patient_b, 'authenticated', 'authenticated',
      patient_b::text || '@emergency-rate-limit.invalid', '', now(),
      '{"provider":"email","providers":["email"]}', '{"full_name":"Arjun Rao"}', now(), now()),
    (admin_id, 'authenticated', 'authenticated',
      admin_id::text || '@emergency-rate-limit.invalid', '', now(),
      '{"provider":"email","providers":["email"]}', '{"full_name":"Aarav Kulkarni"}', now(), now());

  update public.profiles
  set role = 'patient', active = true
  where id in (patient_a, patient_b);

  update public.profiles
  set active = false
  where role = 'admin'
    and id <> admin_id;
  update public.profiles
  set role = 'admin', active = true
  where id = admin_id;

  insert into public.campus_locations (id, name, zone)
  values (
    location_id,
    'Emergency Rate Limit Test ' || substr(patient_a::text, 1, 8),
    'Test Campus Zone'
  );
end;
$setup$;$$, 'Rate-limit test patients and campus location are prepared');

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  current_setting('campuscare.rate_limit.patient_a'),
  true
);
select set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub', current_setting('campuscare.rate_limit.patient_a'),
    'role', 'authenticated'
  )::text,
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select extensions.lives_ok($$do $same_reporter_rate_limit_test$
declare
  first_report record;
  rejected boolean := false;
begin
  select * into first_report
  from public.report_patient_incident(
    'other',
    current_setting('campuscare.rate_limit.location')::uuid,
    null,
    null,
    null,
    null,
    gen_random_uuid()
  );

  if first_report.incident_id is null then
    raise exception 'The first eligible emergency report did not succeed';
  end if;
  perform set_config(
    'campuscare.rate_limit.first_report',
    first_report.incident_id::text,
    true
  );

  begin
    perform * from public.report_patient_incident(
      'other',
      current_setting('campuscare.rate_limit.location')::uuid,
      null,
      null,
      null,
      null,
      gen_random_uuid()
    );
  exception when others then
    rejected := sqlerrm =
      'Emergency submissions are limited to one report every 30 seconds';
  end;

  if not rejected then
    raise exception 'A second report from the same patient was not rate-limited';
  end if;
end;
$same_reporter_rate_limit_test$;$$, 'Same reporter is limited after a successful first report');

reset role;
set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  current_setting('campuscare.rate_limit.patient_b'),
  true
);
select set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub', current_setting('campuscare.rate_limit.patient_b'),
    'role', 'authenticated'
  )::text,
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select extensions.lives_ok($$do $different_reporter_test$
declare
  report_row record;
begin
  select * into report_row
  from public.report_patient_incident(
    'other',
    current_setting('campuscare.rate_limit.location')::uuid,
    null,
    null,
    null,
    null,
    gen_random_uuid()
  );

  if report_row.incident_id is null then
    raise exception 'A different patient was blocked by the first patient''s rate limit';
  end if;
end;
$different_reporter_test$;$$, 'A different reporter can submit while the first reporter is limited');

reset role;
update public.incidents
set reported_at = clock_timestamp() - interval '31 seconds'
where reporter_id = current_setting('campuscare.rate_limit.patient_a')::uuid
  and not is_simulated;

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  current_setting('campuscare.rate_limit.patient_a'),
  true
);
select set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub', current_setting('campuscare.rate_limit.patient_a'),
    'role', 'authenticated'
  )::text,
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select extensions.lives_ok($$do $elapsed_window_test$
declare
  report_row record;
begin
  select * into report_row
  from public.report_patient_incident(
    'other',
    current_setting('campuscare.rate_limit.location')::uuid,
    null,
    null,
    null,
    null,
    gen_random_uuid()
  );

  if report_row.incident_id is null
    or report_row.incident_id =
      current_setting('campuscare.rate_limit.first_report')::uuid
  then
    raise exception 'A report was not allowed after the previous report aged beyond 30 seconds';
  end if;
  perform set_config(
    'campuscare.rate_limit.after_window_report',
    report_row.incident_id::text,
    true
  );
end;
$elapsed_window_test$;$$, 'A report is allowed after its prior timestamp is backdated beyond the window');

reset role;
select set_config(
  'request.jwt.claim.sub',
  current_setting('campuscare.rate_limit.patient_a'),
  true
);
select set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub', current_setting('campuscare.rate_limit.patient_a'),
    'role', 'authenticated'
  )::text,
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select extensions.lives_ok($$do $simulated_exemption_test$
declare
  simulated_incident_id uuid;
begin
  insert into public.incidents (
    reporter_id, type, location_id, is_simulated
  )
  values (
    current_setting('campuscare.rate_limit.patient_a')::uuid,
    'other',
    current_setting('campuscare.rate_limit.location')::uuid,
    true
  )
  returning id into simulated_incident_id;

  if simulated_incident_id is null
    or not exists (
      select 1
      from public.incidents
      where id = simulated_incident_id
        and reporter_id = current_setting('campuscare.rate_limit.patient_a')::uuid
        and is_simulated
    )
  then
    raise exception 'A simulated incident was not inserted despite the recent real report';
  end if;
  perform set_config(
    'campuscare.rate_limit.simulated_incident',
    simulated_incident_id::text,
    true
  );
end;
$simulated_exemption_test$;$$, 'A simulated incident is exempt even when its reporter has a recent real report');

reset role;
update public.incidents
set reported_at = clock_timestamp() - interval '31 seconds'
where reporter_id = current_setting('campuscare.rate_limit.patient_a')::uuid
  and not is_simulated;

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  current_setting('campuscare.rate_limit.patient_a'),
  true
);
select set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub', current_setting('campuscare.rate_limit.patient_a'),
    'role', 'authenticated'
  )::text,
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select extensions.lives_ok($$do $recent_simulation_counts_test$
declare
  rejected boolean := false;
begin
  perform public.cancel_patient_incident(
    current_setting('campuscare.rate_limit.first_report')::uuid
  );

  begin
    perform * from public.report_patient_incident(
      'other',
      current_setting('campuscare.rate_limit.location')::uuid,
      null,
      null,
      null,
      null,
      gen_random_uuid()
    );
  exception when others then
    rejected := sqlerrm =
      'Emergency submissions are limited to one report every 30 seconds';
  end;

  if not rejected then
    raise exception 'A recent simulated incident did not participate in the trigger''s recent-report check';
  end if;
end;
$recent_simulation_counts_test$;$$, 'A recent simulated incident still counts when a real report is submitted');

select * from extensions.finish();
rollback;

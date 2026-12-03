create extension if not exists pgtap with schema extensions;

begin;
select extensions.plan(2);
select extensions.lives_ok($$do $setup$
declare
  patient_a_id uuid := gen_random_uuid();
  patient_b_id uuid := gen_random_uuid();
  officer_user_id uuid := gen_random_uuid();
  officer_id uuid := gen_random_uuid();
  department_id uuid := gen_random_uuid();
  location_id uuid := gen_random_uuid();
  appointment_a_id uuid := gen_random_uuid();
  appointment_b_id uuid := gen_random_uuid();
  incident_a_id uuid := gen_random_uuid();
  incident_b_id uuid := gen_random_uuid();
  slot_a_id uuid := gen_random_uuid();
  slot_b_id uuid := gen_random_uuid();
begin
  perform set_config('campuscare.rls_test.patient_a', patient_a_id::text, true);
  perform set_config('campuscare.rls_test.patient_b', patient_b_id::text, true);
  perform set_config('campuscare.rls_test.appointment_a', appointment_a_id::text, true);
  perform set_config('campuscare.rls_test.appointment_b', appointment_b_id::text, true);
  perform set_config('campuscare.rls_test.incident_a', incident_a_id::text, true);
  perform set_config('campuscare.rls_test.incident_b', incident_b_id::text, true);

  insert into auth.users (
    id,
    aud,
    role,
    email,
    encrypted_password,
    email_confirmed_at,
    raw_app_meta_data,
    raw_user_meta_data,
    created_at,
    updated_at
  )
  values
    (
      patient_a_id,
      'authenticated',
      'authenticated',
      patient_a_id::text || '@rls-test.campuscare.invalid',
      '',
      now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"full_name":"RLS Test Patient A"}'::jsonb,
      now(),
      now()
    ),
    (
      patient_b_id,
      'authenticated',
      'authenticated',
      patient_b_id::text || '@rls-test.campuscare.invalid',
      '',
      now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"full_name":"RLS Test Patient B"}'::jsonb,
      now(),
      now()
    ),
    (
      officer_user_id,
      'authenticated',
      'authenticated',
      officer_user_id::text || '@rls-test.campuscare.invalid',
      '',
      now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"full_name":"RLS Test Officer"}'::jsonb,
      now(),
      now()
    );

  update public.profiles
  set role = 'medical_officer'
  where id = officer_user_id;

  insert into public.departments (id, name)
  values (department_id, 'RLS Test Department');

  insert into public.officer_profiles (id, profile_id, department_id, designation)
  values (officer_id, officer_user_id, department_id, 'RLS Test Officer');

  insert into public.availability_slots (id, officer_id, slot_start, slot_end)
  values
    (slot_a_id, officer_id, now() + interval '1 day', now() + interval '1 day 30 minutes'),
    (slot_b_id, officer_id, now() + interval '1 day 1 hour', now() + interval '1 day 90 minutes');

  insert into public.appointments (
    id,
    patient_id,
    officer_id,
    slot_id,
    reason_category
  )
  values
    (appointment_a_id, patient_a_id, officer_id, slot_a_id, 'RLS test'),
    (appointment_b_id, patient_b_id, officer_id, slot_b_id, 'RLS test');

  insert into public.campus_locations (id, name, zone)
  values (location_id, 'RLS Test Location', 'Test Zone');

  insert into public.incidents (id, reporter_id, type, location_id)
  values
    (incident_a_id, patient_a_id, 'other', location_id),
    (incident_b_id, patient_b_id, 'other', location_id);
end;
$setup$;$$, 'Assertion group: setup');

set local role authenticated;

select set_config(
  'request.jwt.claim.sub',
  current_setting('campuscare.rls_test.patient_a'),
  true
);
select set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub', current_setting('campuscare.rls_test.patient_a'),
    'role', 'authenticated'
  )::text,
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select extensions.lives_ok($$do $assert_isolation$
declare
  patient_a_id uuid := current_setting('campuscare.rls_test.patient_a')::uuid;
  appointment_a_id uuid := current_setting('campuscare.rls_test.appointment_a')::uuid;
  appointment_b_id uuid := current_setting('campuscare.rls_test.appointment_b')::uuid;
  incident_a_id uuid := current_setting('campuscare.rls_test.incident_a')::uuid;
  incident_b_id uuid := current_setting('campuscare.rls_test.incident_b')::uuid;
begin
  if auth.uid() is distinct from patient_a_id then
    raise exception 'Test setup failed: authenticated user is not Patient A';
  end if;

  if (select count(*) from public.appointments where id = appointment_a_id) <> 1 then
    raise exception 'Patient A cannot read their own appointment';
  end if;

  if (select count(*) from public.appointments where id = appointment_b_id) <> 0 then
    raise exception 'RLS failure: Patient A can read Patient B appointment';
  end if;

  if (select count(*) from public.incidents where id = incident_a_id) <> 1 then
    raise exception 'Patient A cannot read their own incident';
  end if;

  if (select count(*) from public.incidents where id = incident_b_id) <> 0 then
    raise exception 'RLS failure: Patient A can read Patient B incident';
  end if;
end;
$assert_isolation$;$$, 'Assertion group: assert_isolation');

select * from extensions.finish();
rollback;

create extension if not exists pgtap with schema extensions;

begin;
select extensions.plan(5);
select extensions.lives_ok($$do $setup$
declare
  patient_id uuid := gen_random_uuid();
  officer_user_id uuid := gen_random_uuid();
  opd_desk_id uuid := gen_random_uuid();
  responder_id uuid := gen_random_uuid();
  admin_id uuid := gen_random_uuid();
  missing_profile_id uuid := gen_random_uuid();
  officer_id uuid := gen_random_uuid();
  department_id uuid := gen_random_uuid();
  future_slot_id uuid := gen_random_uuid();
  past_slot_id uuid := gen_random_uuid();
  booked_slot_id uuid := gen_random_uuid();
  rejected_slot_id uuid := gen_random_uuid();
begin
  perform set_config('campuscare.booking.patient', patient_id::text, true);
  perform set_config('campuscare.booking.officer', officer_user_id::text, true);
  perform set_config('campuscare.booking.opd_desk', opd_desk_id::text, true);
  perform set_config('campuscare.booking.responder', responder_id::text, true);
  perform set_config('campuscare.booking.admin', admin_id::text, true);
  perform set_config('campuscare.booking.missing_profile', missing_profile_id::text, true);
  perform set_config('campuscare.booking.officer_profile', officer_id::text, true);
  perform set_config('campuscare.booking.department', department_id::text, true);
  perform set_config('campuscare.booking.future_slot', future_slot_id::text, true);
  perform set_config('campuscare.booking.past_slot', past_slot_id::text, true);
  perform set_config('campuscare.booking.booked_slot', booked_slot_id::text, true);
  perform set_config('campuscare.booking.rejected_slot', rejected_slot_id::text, true);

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
      patient_id,
      'authenticated',
      'authenticated',
      patient_id::text || '@booking-test.campuscare.invalid',
      '',
      now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"full_name":"Ananya Iyer"}'::jsonb,
      now(),
      now()
    ),
    (
      officer_user_id,
      'authenticated',
      'authenticated',
      officer_user_id::text || '@booking-test.campuscare.invalid',
      '',
      now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"full_name":"Dr. Meera Sharma"}'::jsonb,
      now(),
      now()
    ),
    (
      opd_desk_id,
      'authenticated',
      'authenticated',
      opd_desk_id::text || '@booking-test.campuscare.invalid',
      '',
      now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"full_name":"Rohan Nair"}'::jsonb,
      now(),
      now()
    ),
    (
      responder_id,
      'authenticated',
      'authenticated',
      responder_id::text || '@booking-test.campuscare.invalid',
      '',
      now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"full_name":"Priya Deshmukh"}'::jsonb,
      now(),
      now()
    ),
    (
      admin_id,
      'authenticated',
      'authenticated',
      admin_id::text || '@booking-test.campuscare.invalid',
      '',
      now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"full_name":"Vikram Menon"}'::jsonb,
      now(),
      now()
    ),
    (
      missing_profile_id,
      'authenticated',
      'authenticated',
      missing_profile_id::text || '@booking-test.campuscare.invalid',
      '',
      now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"full_name":"Missing Profile Test"}'::jsonb,
      now(),
      now()
    );

  delete from public.profiles where id = missing_profile_id;

  update public.profiles
  set role = 'medical_officer'
  where id = officer_user_id;

  update public.profiles
  set role = 'opd_desk'
  where id = opd_desk_id;

  update public.profiles
  set role = 'responder'
  where id = responder_id;

  update public.profiles
  set role = 'admin'
  where id = admin_id;

  insert into public.departments (id, name)
  values (department_id, 'Appointment Booking Test Department');

  insert into public.officer_profiles (
    id,
    profile_id,
    department_id,
    designation
  )
  values (
    officer_id,
    officer_user_id,
    department_id,
    'Campus Medical Officer'
  );

  insert into public.availability_slots (
    id,
    officer_id,
    slot_start,
    slot_end,
    is_booked
  )
  values
    (
      future_slot_id,
      officer_id,
      clock_timestamp() + interval '1 day',
      clock_timestamp() + interval '1 day 30 minutes',
      false
    ),
    (
      past_slot_id,
      officer_id,
      clock_timestamp() - interval '2 hours',
      clock_timestamp() - interval '90 minutes',
      false
    ),
    (
      booked_slot_id,
      officer_id,
      clock_timestamp() + interval '2 days',
      clock_timestamp() + interval '2 days 30 minutes',
      true
    ),
    (
      rejected_slot_id,
      officer_id,
      clock_timestamp() + interval '3 days',
      clock_timestamp() + interval '3 days 30 minutes',
      false
    );
end;
$setup$;$$, 'Assertion group: setup');

set local role anon;
select set_config('request.jwt.claim.sub', '', true);
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select set_config('request.jwt.claim.role', 'anon', true);

select extensions.lives_ok($$do $anonymous_test$
declare
  rejected boolean := false;
begin
  if has_function_privilege(
    'anon',
    'public.book_appointment(uuid,text,text)',
    'EXECUTE'
  ) then
    raise exception 'Anonymous role can execute book_appointment';
  end if;

  begin
    perform public.book_appointment(
      current_setting('campuscare.booking.future_slot')::uuid,
      'General consultation',
      null
    );
  exception when insufficient_privilege then
    rejected := true;
  end;

  if not rejected then
    raise exception 'Anonymous booking call was not denied';
  end if;
end;
$anonymous_test$;$$, 'Assertion group: anonymous_test');

reset role;
set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  current_setting('campuscare.booking.officer'),
  true
);
select set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub', current_setting('campuscare.booking.officer'),
    'role', 'authenticated'
  )::text,
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select extensions.lives_ok($$do $non_patient_test$
declare
  future_slot_id uuid := current_setting('campuscare.booking.future_slot')::uuid;
  role_name text;
  identity_setting text;
  identity_id uuid;
  rejected boolean;
begin
  foreach role_name in array array[
    'campuscare.booking.officer',
    'campuscare.booking.opd_desk',
    'campuscare.booking.responder',
    'campuscare.booking.admin'
  ]
  loop
    identity_setting := role_name;
    identity_id := current_setting(identity_setting)::uuid;
    perform set_config('request.jwt.claim.sub', identity_id::text, true);
    perform set_config(
      'request.jwt.claims',
      jsonb_build_object(
        'sub', identity_id,
        'role', 'authenticated'
      )::text,
      true
    );
    perform set_config('request.jwt.claim.role', 'authenticated', true);

    rejected := false;
    begin
      perform public.book_appointment(
        future_slot_id,
        'General consultation',
        null
      );
    exception when others then
      rejected := sqlerrm = 'Patient role required';
    end;

    if not rejected then
      raise exception 'Role % was not rejected by book_appointment', role_name;
    end if;
  end loop;

  if (
    select is_booked
    from public.availability_slots
    where id = future_slot_id
  ) then
    raise exception 'Non-patient call changed slot availability';
  end if;
end;
$non_patient_test$;$$, 'Assertion group: non_patient_test');

reset role;
set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  current_setting('campuscare.booking.missing_profile'),
  true
);
select set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub', current_setting('campuscare.booking.missing_profile'),
    'role', 'authenticated'
  )::text,
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select extensions.lives_ok($$do $missing_profile_test$
declare
  rejected boolean := false;
begin
  begin
    perform public.book_appointment(
      current_setting('campuscare.booking.future_slot')::uuid,
      'General consultation',
      null
    );
  exception when others then
    rejected := sqlerrm = 'Profile not found';
  end;

  if not rejected then
    raise exception 'Authenticated identity without a profile was not rejected';
  end if;

  if (
    select is_booked
    from public.availability_slots
    where id = current_setting('campuscare.booking.future_slot')::uuid
  ) then
    raise exception 'Missing-profile call changed slot availability';
  end if;
end;
$missing_profile_test$;$$, 'Assertion group: missing_profile_test');

reset role;
set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  current_setting('campuscare.booking.patient'),
  true
);
select set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub', current_setting('campuscare.booking.patient'),
    'role', 'authenticated'
  )::text,
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select extensions.lives_ok($$do $patient_tests$
declare
  patient_id uuid := current_setting('campuscare.booking.patient')::uuid;
  future_slot_id uuid := current_setting('campuscare.booking.future_slot')::uuid;
  past_slot_id uuid := current_setting('campuscare.booking.past_slot')::uuid;
  booked_slot_id uuid := current_setting('campuscare.booking.booked_slot')::uuid;
  rejected_slot_id uuid := current_setting('campuscare.booking.rejected_slot')::uuid;
  booked_appointment public.appointments%rowtype;
  rejected boolean;
begin
  if public.current_role() <> 'patient' then
    raise exception 'Test setup did not establish a patient role';
  end if;

  rejected := false;
  begin
    insert into public.appointments (
      patient_id,
      officer_id,
      slot_id,
      reason_category,
      note,
      status
    )
    values (
      patient_id,
      current_setting('campuscare.booking.officer_profile')::uuid,
      booked_slot_id,
      'General consultation',
      'Treatment plan',
      'booked'
    );
  exception when others then
    rejected := sqlerrm = 'Appointment notes must be non-clinical coordination only';
  end;
  if not rejected then
    raise exception 'Patient inserted a clinical appointment note directly';
  end if;

  rejected := false;
  begin
    insert into public.appointments (
      patient_id,
      officer_id,
      slot_id,
      reason_category,
      note,
      status
    )
    values (
      patient_id,
      current_setting('campuscare.booking.officer_profile')::uuid,
      booked_slot_id,
      'General consultation',
      repeat('x', 201),
      'booked'
    );
  exception when others then
    rejected := sqlerrm = 'Note must be 200 characters or fewer';
  end;
  if not rejected then
    raise exception 'Patient inserted an overlong appointment note directly';
  end if;

  rejected := false;
  begin
    insert into public.appointments (
      patient_id,
      officer_id,
      slot_id,
      reason_category,
      note,
      status
    )
    values (
      current_setting('campuscare.booking.officer')::uuid,
      current_setting('campuscare.booking.officer_profile')::uuid,
      booked_slot_id,
      'General consultation',
      null,
      'booked'
    );
  exception when others then
    rejected := sqlerrm = 'Patients may only create their own booked appointments';
  end;
  if not rejected then
    raise exception 'Patient directly inserted an appointment for another account';
  end if;

  select * into booked_appointment
  from public.book_appointment(
    future_slot_id,
    'General consultation',
    'Campus logistics'
  );

  if booked_appointment.patient_id <> auth.uid()
    or booked_appointment.patient_id <> patient_id
    or booked_appointment.slot_id <> future_slot_id
  then
    raise exception 'Patient booking did not derive identity from auth.uid()';
  end if;

  rejected := false;
  begin
    perform public.book_appointment(
      past_slot_id,
      'General consultation',
      null
    );
  exception when others then
    rejected := sqlerrm = 'Slot is in the past';
  end;
  if not rejected then
    raise exception 'Past slot was not rejected';
  end if;
  if (
    select is_booked
    from public.availability_slots
    where id = past_slot_id
  ) then
    raise exception 'Past-slot rejection changed slot availability';
  end if;

  rejected := false;
  begin
    perform public.book_appointment(
      booked_slot_id,
      'General consultation',
      null
    );
  exception when others then
    rejected := sqlerrm = 'Slot is already booked';
  end;
  if not rejected then
    raise exception 'Already-booked slot was not rejected';
  end if;
  if not (
    select is_booked
    from public.availability_slots
    where id = booked_slot_id
  ) then
    raise exception 'Already-booked slot rejection changed availability';
  end if;

  rejected := false;
  begin
    perform public.book_appointment(
      rejected_slot_id,
      'General consultation',
      'Treatment plan'
    );
  exception when others then
    rejected := sqlerrm = 'Appointment notes must be non-clinical coordination only';
  end;
  if not rejected then
    raise exception 'Clinical appointment note was not rejected';
  end if;
  if (
    select is_booked
    from public.availability_slots
    where id = rejected_slot_id
  ) then
    raise exception 'Unsupported-note rejection changed slot availability';
  end if;

  rejected := false;
  begin
    perform public.book_appointment(
      rejected_slot_id,
      'General consultation',
      repeat('x', 201)
    );
  exception when others then
    rejected := sqlerrm = 'Note must be 200 characters or fewer';
  end;
  if not rejected then
    raise exception 'Overlong appointment note was not rejected';
  end if;
  if (
    select is_booked
    from public.availability_slots
    where id = rejected_slot_id
  ) then
    raise exception 'Overlong-note rejection changed slot availability';
  end if;

  rejected := false;
  begin
    perform public.book_appointment(
      rejected_slot_id,
      'Unsupported reason category',
      null
    );
  exception when others then
    rejected := sqlerrm = 'Unsupported reason category';
  end;
  if not rejected then
    raise exception 'Unsupported reason category was not rejected';
  end if;
  if (
    select is_booked
    from public.availability_slots
    where id = rejected_slot_id
  ) then
    raise exception 'Unsupported-category rejection changed slot availability';
  end if;

  rejected := false;
  begin
    perform public.book_appointment(
      future_slot_id,
      'General consultation',
      null
    );
  exception when others then
    rejected := sqlerrm = 'Slot is already booked';
  end;
  if not rejected then
    raise exception 'Sequential duplicate booking call was not rejected';
  end if;

  if (
    select count(*)
    from public.appointments
    where slot_id = future_slot_id
  ) <> 1 then
    raise exception 'Duplicate call created more than one appointment';
  end if;
  if not (
    select is_booked
    from public.availability_slots
    where id = future_slot_id
  ) then
    raise exception 'Successful booking did not mark the slot unavailable';
  end if;
end;
$patient_tests$;$$, 'Assertion group: patient_tests');

select * from extensions.finish();
rollback;

create extension if not exists pgtap with schema extensions;

begin;
select extensions.plan(7);

select extensions.lives_ok($$do $staff_history_setup$
declare
  patient_today_appointment uuid := gen_random_uuid();
  patient_future_appointment uuid := gen_random_uuid();
  patient_past uuid := gen_random_uuid();
  patient_today_waiting uuid := gen_random_uuid();
  patient_other_officer_appointment uuid := gen_random_uuid();
  patient_other_officer_queue uuid := gen_random_uuid();
  officer_user uuid := gen_random_uuid();
  other_officer_user uuid := gen_random_uuid();
  desk_user uuid := gen_random_uuid();
  admin_user uuid := gen_random_uuid();
  department_id uuid := gen_random_uuid();
  other_department_id uuid := gen_random_uuid();
  officer_id uuid := gen_random_uuid();
  other_officer_id uuid := gen_random_uuid();
  slot_today uuid := gen_random_uuid();
  slot_future uuid := gen_random_uuid();
  slot_past uuid := gen_random_uuid();
  slot_other_officer uuid := gen_random_uuid();
  appointment_today uuid := gen_random_uuid();
  appointment_future uuid := gen_random_uuid();
  appointment_past uuid := gen_random_uuid();
  appointment_other_officer uuid := gen_random_uuid();
  queue_today_waiting uuid := gen_random_uuid();
  queue_today_done uuid := gen_random_uuid();
  queue_past_done uuid := gen_random_uuid();
  queue_other_officer_today uuid := gen_random_uuid();
  today_start timestamptz :=
    (date_trunc('day', timezone('Asia/Kolkata', now())) + interval '12 hours')
      at time zone 'Asia/Kolkata';
  today_date date := (timezone('Asia/Kolkata', now()))::date;
begin
  perform set_config('campuscare.staff_access.patient_today', patient_today_appointment::text, true);
  perform set_config('campuscare.staff_access.patient_future', patient_future_appointment::text, true);
  perform set_config('campuscare.staff_access.patient_past', patient_past::text, true);
  perform set_config('campuscare.staff_access.patient_waiting', patient_today_waiting::text, true);
  perform set_config('campuscare.staff_access.patient_other_officer_appointment', patient_other_officer_appointment::text, true);
  perform set_config('campuscare.staff_access.patient_other_officer_queue', patient_other_officer_queue::text, true);
  perform set_config('campuscare.staff_access.officer', officer_user::text, true);
  perform set_config('campuscare.staff_access.other_officer', other_officer_user::text, true);
  perform set_config('campuscare.staff_access.desk', desk_user::text, true);
  perform set_config('campuscare.staff_access.admin', admin_user::text, true);
  perform set_config('campuscare.staff_access.appointment_today', appointment_today::text, true);
  perform set_config('campuscare.staff_access.appointment_future', appointment_future::text, true);
  perform set_config('campuscare.staff_access.appointment_past', appointment_past::text, true);
  perform set_config('campuscare.staff_access.appointment_other_officer', appointment_other_officer::text, true);
  perform set_config('campuscare.staff_access.queue_today_waiting', queue_today_waiting::text, true);
  perform set_config('campuscare.staff_access.queue_today_done', queue_today_done::text, true);
  perform set_config('campuscare.staff_access.queue_past_done', queue_past_done::text, true);
  perform set_config('campuscare.staff_access.queue_other_officer_today', queue_other_officer_today::text, true);

  insert into auth.users (
    id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  )
  select
    fixture.id,
    'authenticated',
    'authenticated',
    fixture.id::text || '@staff-history-test.invalid',
    '',
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object('full_name', fixture.full_name),
    now(),
    now()
  from (values
    (patient_today_appointment, 'Staff History Today Appointment'::text),
    (patient_future_appointment, 'Staff History Future Appointment'::text),
    (patient_past, 'Staff History Past Visit'::text),
    (patient_today_waiting, 'Staff History Waiting Queue'::text),
    (patient_other_officer_appointment, 'Staff History Other Officer Appointment'::text),
    (patient_other_officer_queue, 'Staff History Other Officer Queue'::text),
    (officer_user, 'Staff History Medical Officer'::text),
    (other_officer_user, 'Staff History Other Medical Officer'::text),
    (desk_user, 'Staff History OPD Desk'::text),
    (admin_user, 'Staff History Administrator'::text)
  ) as fixture(id, full_name);

  update public.profiles set role = 'medical_officer' where id in (officer_user, other_officer_user);
  update public.profiles set role = 'opd_desk' where id = desk_user;
  update public.profiles set role = 'admin' where id = admin_user;

  insert into public.departments (id, name)
  values
    (department_id, 'Staff History Test Department A'),
    (other_department_id, 'Staff History Test Department B');
  insert into public.officer_profiles (
    id, profile_id, department_id, designation
  )
  values
    (officer_id, officer_user, department_id, 'Staff History Test Officer A'),
    (other_officer_id, other_officer_user, other_department_id, 'Staff History Test Officer B');

  insert into public.availability_slots (id, officer_id, slot_start, slot_end, is_booked)
  values
    (slot_today, officer_id, today_start, today_start + interval '30 minutes', true),
    (slot_future, officer_id, today_start + interval '1 day', today_start + interval '1 day 30 minutes', true),
    (slot_past, officer_id, today_start - interval '1 day', today_start - interval '1 day' + interval '30 minutes', true),
    (slot_other_officer, other_officer_id, today_start + interval '1 day 1 hour', today_start + interval '1 day 90 minutes', true);

  insert into public.appointments (
    id, patient_id, officer_id, slot_id, reason_category, status
  )
  values
    (appointment_today, patient_today_appointment, officer_id, slot_today, 'Routine coordination', 'completed'),
    (appointment_future, patient_future_appointment, officer_id, slot_future, 'Routine coordination', 'booked'),
    (appointment_past, patient_past, officer_id, slot_past, 'Routine coordination', 'completed'),
    (appointment_other_officer, patient_other_officer_appointment, other_officer_id, slot_other_officer, 'Routine coordination', 'booked');

  insert into public.opd_queue_entries (
    id, appointment_id, patient_id, officer_id, queue_date,
    token_number, queue_order, status
  )
  values
    (queue_today_waiting, null, patient_today_waiting, officer_id, today_date, 951, 1, 'waiting'),
    (queue_today_done, appointment_today, patient_today_appointment, officer_id, today_date, 952, 2, 'done'),
    (queue_past_done, appointment_past, patient_past, officer_id, today_date - 1, 953, 1, 'done'),
    (queue_other_officer_today, null, patient_other_officer_queue, other_officer_id, today_date, 954, 1, 'waiting');
end;
$staff_history_setup$;$$, 'staff history fixtures are created');

set local role authenticated;
select set_config('request.jwt.claim.sub', current_setting('campuscare.staff_access.officer'), true);
select set_config(
  'request.jwt.claims',
  jsonb_build_object('sub', current_setting('campuscare.staff_access.officer'), 'role', 'authenticated')::text,
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select extensions.lives_ok($$do $officer_appointments$
begin
  if public.current_role() <> 'medical_officer' then
    raise exception 'Fixture user is not a medical officer';
  end if;

  if (
    select count(*)
    from public.appointments as appointment
    join public.availability_slots as slot on slot.id = appointment.slot_id
    where appointment.id in (
      current_setting('campuscare.staff_access.appointment_today')::uuid,
      current_setting('campuscare.staff_access.appointment_future')::uuid
    )
      and slot.slot_start is not null
  ) <> 2 then
    raise exception 'Officer dashboard cannot read own today and future appointment rows';
  end if;

  if exists (
    select 1
    from public.appointments
    where id in (
      current_setting('campuscare.staff_access.appointment_past')::uuid,
      current_setting('campuscare.staff_access.appointment_other_officer')::uuid
    )
  ) then
    raise exception 'Officer can read historical or another officer appointment rows';
  end if;
end;
$officer_appointments$;$$, 'officer dashboard appointment reads include today and future only');

select extensions.lives_ok($$do $officer_queue$
begin
  if (
    select count(*)
    from public.opd_queue_entries
    where id in (
      current_setting('campuscare.staff_access.queue_today_waiting')::uuid,
      current_setting('campuscare.staff_access.queue_today_done')::uuid
    )
  ) <> 2 then
    raise exception 'Officer queue cannot read same-day waiting and completed entries';
  end if;

  if exists (
    select 1
    from public.opd_queue_entries
    where id in (
      current_setting('campuscare.staff_access.queue_past_done')::uuid,
      current_setting('campuscare.staff_access.queue_other_officer_today')::uuid
    )
  ) then
    raise exception 'Officer can read historical or another officer queue rows';
  end if;
end;
$officer_queue$;$$, 'officer queue reads include all own statuses today and no history');

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', current_setting('campuscare.staff_access.desk'), true);
select set_config(
  'request.jwt.claims',
  jsonb_build_object('sub', current_setting('campuscare.staff_access.desk'), 'role', 'authenticated')::text,
  true
);

select extensions.lives_ok($$do $desk_queue$
begin
  if (
    select count(*)
    from public.opd_queue_entries
    where id in (
      current_setting('campuscare.staff_access.queue_today_waiting')::uuid,
      current_setting('campuscare.staff_access.queue_today_done')::uuid,
      current_setting('campuscare.staff_access.queue_other_officer_today')::uuid
    )
  ) <> 3 then
    raise exception 'Desk cannot read all current-day queue entries including completed entries';
  end if;

  if exists (
    select 1
    from public.opd_queue_entries
    where id = current_setting('campuscare.staff_access.queue_past_done')::uuid
  ) then
    raise exception 'Desk can read a historical queue entry';
  end if;
end;
$desk_queue$;$$, 'desk queue reads span officers for today and retain completed entries');

select extensions.lives_ok($$do $desk_appointments$
begin
  if (
    select count(*)
    from public.appointments
    where id = current_setting('campuscare.staff_access.appointment_today')::uuid
  ) <> 1
    or exists (
      select 1
      from public.appointments
      where id in (
        current_setting('campuscare.staff_access.appointment_future')::uuid,
        current_setting('campuscare.staff_access.appointment_past')::uuid
      )
    )
  then
    raise exception 'Desk appointment check-in query lost its today-only scope';
  end if;
end;
$desk_appointments$;$$, 'desk appointment query remains same-day only');

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', current_setting('campuscare.staff_access.admin'), true);
select set_config(
  'request.jwt.claims',
  jsonb_build_object('sub', current_setting('campuscare.staff_access.admin'), 'role', 'authenticated')::text,
  true
);

select extensions.lives_ok($$do $admin_access$
begin
  if (
    select count(*)
    from public.appointments
    where id in (
      current_setting('campuscare.staff_access.appointment_today')::uuid,
      current_setting('campuscare.staff_access.appointment_future')::uuid,
      current_setting('campuscare.staff_access.appointment_past')::uuid,
      current_setting('campuscare.staff_access.appointment_other_officer')::uuid
    )
  ) <> 4
    or (
      select count(*)
      from public.opd_queue_entries
      where id in (
        current_setting('campuscare.staff_access.queue_today_waiting')::uuid,
        current_setting('campuscare.staff_access.queue_today_done')::uuid,
        current_setting('campuscare.staff_access.queue_past_done')::uuid,
        current_setting('campuscare.staff_access.queue_other_officer_today')::uuid
      )
    ) <> 4
  then
    raise exception 'Admin historical appointment or queue access changed';
  end if;
end;
$admin_access$;$$, 'admin retains historical appointment and queue access');

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', current_setting('campuscare.staff_access.patient_past'), true);
select set_config(
  'request.jwt.claims',
  jsonb_build_object('sub', current_setting('campuscare.staff_access.patient_past'), 'role', 'authenticated')::text,
  true
);

select extensions.lives_ok($$do $patient_access$
begin
  if (select count(*) from public.appointments) <> 1
    or (select count(*) from public.opd_queue_entries) <> 1
  then
    raise exception 'Patient own historical appointment or queue access changed';
  end if;
end;
$patient_access$;$$, 'patient retains only own historical appointment and queue rows');

reset role;
select * from extensions.finish();
rollback;

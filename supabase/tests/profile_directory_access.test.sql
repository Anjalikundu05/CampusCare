create extension if not exists pgtap with schema extensions;

begin;
select extensions.plan(9);

select extensions.lives_ok($$do $setup$
declare
  patient_today_appointment uuid := gen_random_uuid();
  patient_future_appointment uuid := gen_random_uuid();
  patient_past_appointment uuid := gen_random_uuid();
  patient_today_queue uuid := gen_random_uuid();
  patient_today_done_queue uuid := gen_random_uuid();
  patient_past_queue uuid := gen_random_uuid();
  patient_other_officer uuid := gen_random_uuid();
  patient_active_incident uuid := gen_random_uuid();
  patient_resolved_incident uuid := gen_random_uuid();
  patient_cancelled_incident uuid := gen_random_uuid();
  patient_other_responder_incident uuid := gen_random_uuid();
  patient_officer_assigned_incident uuid := gen_random_uuid();
  patient_desk_assigned_incident uuid := gen_random_uuid();
  officer_user uuid := gen_random_uuid();
  other_officer_user uuid := gen_random_uuid();
  desk_user uuid := gen_random_uuid();
  responder_user uuid := gen_random_uuid();
  other_responder_user uuid := gen_random_uuid();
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
  location_id uuid := gen_random_uuid();
  incident_active uuid := gen_random_uuid();
  incident_resolved uuid := gen_random_uuid();
  incident_cancelled uuid := gen_random_uuid();
  incident_other_responder uuid := gen_random_uuid();
  incident_assigned_officer uuid := gen_random_uuid();
  incident_assigned_desk uuid := gen_random_uuid();
  today_start timestamptz :=
    (date_trunc('day', timezone('Asia/Kolkata', now())) + interval '12 hours')
      at time zone 'Asia/Kolkata';
  today_date date := (timezone('Asia/Kolkata', now()))::date;
begin
  perform set_config('campuscare.profile_directory.patient_today_appointment', patient_today_appointment::text, true);
  perform set_config('campuscare.profile_directory.patient_future_appointment', patient_future_appointment::text, true);
  perform set_config('campuscare.profile_directory.patient_past_appointment', patient_past_appointment::text, true);
  perform set_config('campuscare.profile_directory.patient_today_queue', patient_today_queue::text, true);
  perform set_config('campuscare.profile_directory.patient_today_done_queue', patient_today_done_queue::text, true);
  perform set_config('campuscare.profile_directory.patient_past_queue', patient_past_queue::text, true);
  perform set_config('campuscare.profile_directory.patient_other_officer', patient_other_officer::text, true);
  perform set_config('campuscare.profile_directory.patient_active_incident', patient_active_incident::text, true);
  perform set_config('campuscare.profile_directory.patient_resolved_incident', patient_resolved_incident::text, true);
  perform set_config('campuscare.profile_directory.patient_cancelled_incident', patient_cancelled_incident::text, true);
  perform set_config('campuscare.profile_directory.patient_other_responder_incident', patient_other_responder_incident::text, true);
  perform set_config('campuscare.profile_directory.patient_officer_assigned_incident', patient_officer_assigned_incident::text, true);
  perform set_config('campuscare.profile_directory.patient_desk_assigned_incident', patient_desk_assigned_incident::text, true);
  perform set_config('campuscare.profile_directory.officer', officer_user::text, true);
  perform set_config('campuscare.profile_directory.other_officer', other_officer_user::text, true);
  perform set_config('campuscare.profile_directory.desk', desk_user::text, true);
  perform set_config('campuscare.profile_directory.responder', responder_user::text, true);
  perform set_config('campuscare.profile_directory.other_responder', other_responder_user::text, true);
  perform set_config('campuscare.profile_directory.admin', admin_user::text, true);
  perform set_config('campuscare.profile_directory.officer_incident', incident_assigned_officer::text, true);
  perform set_config('campuscare.profile_directory.desk_incident', incident_assigned_desk::text, true);
  perform set_config('campuscare.profile_directory.resolved_incident', incident_resolved::text, true);
  perform set_config('campuscare.profile_directory.cancelled_incident', incident_cancelled::text, true);

  insert into auth.users (
    id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  )
  select
    fixture.id,
    'authenticated',
    'authenticated',
    fixture.id::text || '@profile-directory-test.invalid',
    '',
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object('full_name', fixture.full_name),
    now(),
    now()
  from (values
    (patient_today_appointment, 'Directory Today Appointment'::text),
    (patient_future_appointment, 'Directory Future Appointment'::text),
    (patient_past_appointment, 'Directory Past Appointment'::text),
    (patient_today_queue, 'Directory Today Queue'::text),
    (patient_today_done_queue, 'Directory Today Completed Queue'::text),
    (patient_past_queue, 'Directory Past Queue'::text),
    (patient_other_officer, 'Directory Other Officer'::text),
    (patient_active_incident, 'Directory Active Incident'::text),
    (patient_resolved_incident, 'Directory Resolved Incident'::text),
    (patient_cancelled_incident, 'Directory Cancelled Incident'::text),
    (patient_other_responder_incident, 'Directory Other Responder Incident'::text),
    (patient_officer_assigned_incident, 'Directory Officer Assigned Incident'::text),
    (patient_desk_assigned_incident, 'Directory Desk Assigned Incident'::text),
    (officer_user, 'Directory Medical Officer'::text),
    (other_officer_user, 'Directory Other Medical Officer'::text),
    (desk_user, 'Directory OPD Desk'::text),
    (responder_user, 'Directory Responder'::text),
    (other_responder_user, 'Directory Other Responder'::text),
    (admin_user, 'Directory Admin'::text)
  ) as fixture(id, full_name);

  update public.profiles set role = 'medical_officer' where id = officer_user;
  update public.profiles set role = 'medical_officer' where id = other_officer_user;
  update public.profiles set role = 'opd_desk' where id = desk_user;
  update public.profiles set role = 'responder' where id in (responder_user, other_responder_user);
  update public.profiles set role = 'admin' where id = admin_user;

  insert into public.departments (id, name)
  values
    (department_id, 'Directory Test Department A'),
    (other_department_id, 'Directory Test Department B');
  insert into public.officer_profiles (
    id, profile_id, department_id, designation
  )
  values
    (officer_id, officer_user, department_id, 'Directory Test Officer A'),
    (other_officer_id, other_officer_user, other_department_id, 'Directory Test Officer B');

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
    (appointment_past, patient_past_appointment, officer_id, slot_past, 'Routine coordination', 'completed'),
    (appointment_other_officer, patient_other_officer, other_officer_id, slot_other_officer, 'Routine coordination', 'booked');

  insert into public.opd_queue_entries (
    patient_id, officer_id, queue_date, token_number, queue_order, status
  )
  values
    (patient_today_queue, officer_id, today_date, 801, 1, 'waiting'),
    (patient_today_done_queue, officer_id, today_date, 802, 2, 'done'),
    (patient_past_queue, officer_id, today_date - 1, 803, 1, 'done'),
    (patient_other_officer, other_officer_id, today_date, 804, 1, 'waiting');

  insert into public.campus_locations (id, name, zone)
  values (location_id, 'Directory Test Location', 'Central');

  insert into public.incidents (
    id, reporter_id, type, location_id, assigned_to, status,
    resolved_at, resolution_category
  )
  values
    (incident_active, patient_active_incident, 'other', location_id, responder_user, 'acknowledged', null, null),
    (incident_resolved, patient_resolved_incident, 'other', location_id, responder_user, 'resolved', now(), 'handled_on_site'),
    (incident_cancelled, patient_cancelled_incident, 'other', location_id, responder_user, 'cancelled', null, null),
    (incident_other_responder, patient_other_responder_incident, 'other', location_id, other_responder_user, 'reported', null, null),
    (incident_assigned_officer, patient_officer_assigned_incident, 'other', location_id, officer_user, 'reported', null, null),
    (incident_assigned_desk, patient_desk_assigned_incident, 'other', location_id, desk_user, 'reported', null, null);
end;
$setup$;$$, 'setup creates isolated directory fixtures');

select extensions.lives_ok($$do $projection_and_grants$
declare
  view_columns text[];
begin
  select array_agg(column_name::text order by ordinal_position)
  into view_columns
  from information_schema.columns
  where table_schema = 'public'
    and table_name = 'profile_directory';

  if view_columns is distinct from array[
    'id', 'full_name', 'college_id', 'department_or_hostel'
  ]::text[] then
    raise exception 'profile_directory projection changed: %', view_columns;
  end if;

  if not has_table_privilege('authenticated', 'public.profile_directory', 'SELECT')
    or has_table_privilege('anon', 'public.profile_directory', 'SELECT')
    or has_table_privilege('authenticated', 'public.profile_directory', 'INSERT')
    or has_table_privilege('authenticated', 'public.profile_directory', 'UPDATE')
    or has_table_privilege('authenticated', 'public.profile_directory', 'DELETE')
  then
    raise exception 'profile_directory grants exceed authenticated read-only access';
  end if;

  if exists (
    select 1
    from pg_class as relation
    cross join lateral aclexplode(
      coalesce(relation.relacl, acldefault('r', relation.relowner))
    ) as grant_entry
    where relation.oid = 'public.profile_directory'::regclass
      and grant_entry.grantee = 0
      and grant_entry.privilege_type = 'SELECT'
  ) then
    raise exception 'PUBLIC has SELECT on profile_directory';
  end if;

  if coalesce((
    select relation.reloptions @> array['security_invoker=true']
    from pg_class as relation
    where relation.oid = 'public.profile_directory'::regclass
  ), false) then
    raise exception 'profile_directory unexpectedly uses security_invoker';
  end if;
end;
$projection_and_grants$;$$, 'projection, grants, and definer behavior are preserved');

set local role authenticated;
select set_config('request.jwt.claim.sub', current_setting('campuscare.profile_directory.officer'), true);
select set_config(
  'request.jwt.claims',
  jsonb_build_object('sub', current_setting('campuscare.profile_directory.officer'), 'role', 'authenticated')::text,
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select extensions.lives_ok($$do $officer_appointments$
begin
  if (
    select count(*) from public.profile_directory
    where id in (
      current_setting('campuscare.profile_directory.patient_today_appointment')::uuid,
      current_setting('campuscare.profile_directory.patient_future_appointment')::uuid
    )
  ) <> 2 then
    raise exception 'Officer cannot see patients with today and future appointments';
  end if;

  if exists (
    select 1 from public.profile_directory
    where id in (
      current_setting('campuscare.profile_directory.patient_past_appointment')::uuid,
      current_setting('campuscare.profile_directory.patient_other_officer')::uuid,
      current_setting('campuscare.profile_directory.patient_officer_assigned_incident')::uuid
    )
  ) then
    raise exception 'Officer can see historical, other-officer, or incident-only patient details';
  end if;
end;
$officer_appointments$;$$, 'medical officer sees only own today and future appointment details');

select extensions.lives_ok($$do $officer_queue$
begin
  if (
    select count(*) from public.profile_directory
    where id in (
      current_setting('campuscare.profile_directory.patient_today_queue')::uuid,
      current_setting('campuscare.profile_directory.patient_today_done_queue')::uuid
    )
  ) <> 2 then
    raise exception 'Officer cannot see patients with waiting and completed queues today';
  end if;

  if exists (
    select 1 from public.profile_directory
    where id in (
      current_setting('campuscare.profile_directory.patient_past_queue')::uuid,
      current_setting('campuscare.profile_directory.patient_other_officer')::uuid
    )
  ) then
    raise exception 'Officer can see historical or other-officer queue patient details';
  end if;
end;
$officer_queue$;$$, 'medical officer queue details are limited to today');

select set_config('request.jwt.claim.sub', current_setting('campuscare.profile_directory.desk'), true);
select set_config(
  'request.jwt.claims',
  jsonb_build_object('sub', current_setting('campuscare.profile_directory.desk'), 'role', 'authenticated')::text,
  true
);

select extensions.lives_ok($$do $desk_scope$
begin
  if (
    select count(*) from public.profile_directory
    where id in (
      current_setting('campuscare.profile_directory.patient_today_appointment')::uuid,
      current_setting('campuscare.profile_directory.patient_today_queue')::uuid,
      current_setting('campuscare.profile_directory.patient_today_done_queue')::uuid,
      current_setting('campuscare.profile_directory.patient_other_officer')::uuid
    )
  ) <> 4 then
    raise exception 'OPD desk cannot see patients with appointments and queue entries today, including completed entries';
  end if;

  if exists (
    select 1 from public.profile_directory
    where id in (
      current_setting('campuscare.profile_directory.patient_future_appointment')::uuid,
      current_setting('campuscare.profile_directory.patient_past_appointment')::uuid,
      current_setting('campuscare.profile_directory.patient_past_queue')::uuid,
      current_setting('campuscare.profile_directory.patient_desk_assigned_incident')::uuid
    )
  ) then
    raise exception 'OPD desk can see future, historical, or incident-only patient details';
  end if;
end;
$desk_scope$;$$, 'OPD desk retains today-only details and same-day completed queue rows');

select set_config('request.jwt.claim.sub', current_setting('campuscare.profile_directory.responder'), true);
select set_config(
  'request.jwt.claims',
  jsonb_build_object('sub', current_setting('campuscare.profile_directory.responder'), 'role', 'authenticated')::text,
  true
);

select extensions.lives_ok($$do $responder_directory$
begin
  if (select count(*) from public.profile_directory
      where id = current_setting('campuscare.profile_directory.patient_active_incident')::uuid) <> 1
  then
    raise exception 'Responder cannot see an actively assigned incident reporter';
  end if;

  if exists (
    select 1 from public.profile_directory
    where id in (
      current_setting('campuscare.profile_directory.patient_resolved_incident')::uuid,
      current_setting('campuscare.profile_directory.patient_cancelled_incident')::uuid,
      current_setting('campuscare.profile_directory.patient_other_responder_incident')::uuid,
      current_setting('campuscare.profile_directory.patient_officer_assigned_incident')::uuid,
      current_setting('campuscare.profile_directory.patient_desk_assigned_incident')::uuid,
      current_setting('campuscare.profile_directory.patient_future_appointment')::uuid,
      current_setting('campuscare.profile_directory.patient_today_queue')::uuid
    )
  ) then
    raise exception 'Responder can see resolved, cancelled, unrelated, or non-incident patient details';
  end if;
end;
$responder_directory$;$$, 'responder directory access is role-, assignment-, and active-status-scoped');

select extensions.lives_ok($$do $responder_history$
begin
  if (
    select count(*) from public.get_responder_incidents(true, null)
    where incident_id = current_setting('campuscare.profile_directory.resolved_incident')::uuid
  ) <> 1 then
    raise exception 'Authorized resolved incident disappeared from responder history';
  end if;

  if (
    select count(*) from public.get_responder_incidents(
      true,
      current_setting('campuscare.profile_directory.cancelled_incident')::uuid
    )
    where incident_id = current_setting('campuscare.profile_directory.cancelled_incident')::uuid
  ) <> 1 then
    raise exception 'Authorized cancelled incident detail disappeared from responder history workflow';
  end if;
end;
$responder_history$;$$, 'dedicated responder history retains assigned resolved and cancelled incident details');

select set_config('request.jwt.claim.sub', current_setting('campuscare.profile_directory.patient_today_appointment'), true);
select set_config(
  'request.jwt.claims',
  jsonb_build_object('sub', current_setting('campuscare.profile_directory.patient_today_appointment'), 'role', 'authenticated')::text,
  true
);

select extensions.lives_ok($$do $patient_profile$
begin
  if (select count(*) from public.profiles
      where id = current_setting('campuscare.profile_directory.patient_today_appointment')::uuid) <> 1
    or (select count(*) from public.profiles
        where id = current_setting('campuscare.profile_directory.patient_future_appointment')::uuid) <> 0
  then
    raise exception 'Patient own-profile access changed';
  end if;

  if (select count(*) from public.profile_directory) <> 0 then
    raise exception 'Patient can read the staff profile directory';
  end if;
end;
$patient_profile$;$$, 'patient retains own-profile access without directory access');

select set_config('request.jwt.claim.sub', current_setting('campuscare.profile_directory.admin'), true);
select set_config(
  'request.jwt.claims',
  jsonb_build_object('sub', current_setting('campuscare.profile_directory.admin'), 'role', 'authenticated')::text,
  true
);

select extensions.lives_ok($$do $admin_profile$
begin
  if (select count(*) from public.profiles
      where id = current_setting('campuscare.profile_directory.patient_past_appointment')::uuid) <> 1
  then
    raise exception 'Admin profile access changed';
  end if;

  if (select count(*) from public.profile_directory) <> 0 then
    raise exception 'Admin directory behavior changed';
  end if;
end;
$admin_profile$;$$, 'admin retains direct profile access without changing directory behavior');

reset role;
select * from extensions.finish();
rollback;

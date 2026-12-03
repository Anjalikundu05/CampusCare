create extension if not exists pgtap with schema extensions;

begin;
select extensions.plan(10);
select extensions.lives_ok($$do $setup$
declare
  patient_id uuid := gen_random_uuid();
  other_patient_id uuid := gen_random_uuid();
  queue_patient_three uuid := gen_random_uuid();
  queue_patient_four uuid := gen_random_uuid();
  officer_user_id uuid := gen_random_uuid();
  responder_id uuid := gen_random_uuid();
  admin_id uuid := gen_random_uuid();
  department_id uuid := gen_random_uuid();
  officer_id uuid := gen_random_uuid();
  location_id uuid := gen_random_uuid();
  booking_slot_id uuid := gen_random_uuid();
  reschedule_slot_id uuid := gen_random_uuid();
  reminder_slot_id uuid := gen_random_uuid();
  reminder_outside_slot_id uuid := gen_random_uuid();
  queue_one_id uuid := gen_random_uuid();
  queue_two_id uuid := gen_random_uuid();
  queue_three_id uuid := gen_random_uuid();
  queue_four_id uuid := gen_random_uuid();
  escalated_incident_id uuid := gen_random_uuid();
begin
  perform set_config('campuscare.notifications.patient', patient_id::text, true);
  perform set_config('campuscare.notifications.other_patient', other_patient_id::text, true);
  perform set_config('campuscare.notifications.queue_three', queue_patient_three::text, true);
  perform set_config('campuscare.notifications.queue_four', queue_patient_four::text, true);
  perform set_config('campuscare.notifications.officer_user', officer_user_id::text, true);
  perform set_config('campuscare.notifications.responder', responder_id::text, true);
  perform set_config('campuscare.notifications.admin', admin_id::text, true);
  perform set_config('campuscare.notifications.department', department_id::text, true);
  perform set_config('campuscare.notifications.officer', officer_id::text, true);
  perform set_config('campuscare.notifications.location', location_id::text, true);
  perform set_config('campuscare.notifications.booking_slot', booking_slot_id::text, true);
  perform set_config('campuscare.notifications.reschedule_slot', reschedule_slot_id::text, true);
  perform set_config('campuscare.notifications.reminder_slot', reminder_slot_id::text, true);
  perform set_config('campuscare.notifications.reminder_outside_slot', reminder_outside_slot_id::text, true);
  perform set_config('campuscare.notifications.queue_one', queue_one_id::text, true);
  perform set_config('campuscare.notifications.queue_two', queue_two_id::text, true);
  perform set_config('campuscare.notifications.queue_three_entry', queue_three_id::text, true);
  perform set_config('campuscare.notifications.queue_four_entry', queue_four_id::text, true);
  perform set_config('campuscare.notifications.escalated_incident', escalated_incident_id::text, true);

  -- Keep the global processor scoped to incidents created by this transaction.
  update public.incidents
  set acknowledged_at = clock_timestamp()
  where status in ('reported', 'escalated')
    and acknowledged_at is null;

  insert into auth.users (
    id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  )
  values
    (patient_id, 'authenticated', 'authenticated', patient_id::text || '@notifications-test.invalid', '', now(),
      '{"provider":"email","providers":["email"]}', '{"full_name":"Ananya Iyer"}', now(), now()),
    (other_patient_id, 'authenticated', 'authenticated', other_patient_id::text || '@notifications-test.invalid', '', now(),
      '{"provider":"email","providers":["email"]}', '{"full_name":"Rohan Nair"}', now(), now()),
    (queue_patient_three, 'authenticated', 'authenticated', queue_patient_three::text || '@notifications-test.invalid', '', now(),
      '{"provider":"email","providers":["email"]}', '{"full_name":"Isha Nair"}', now(), now()),
    (queue_patient_four, 'authenticated', 'authenticated', queue_patient_four::text || '@notifications-test.invalid', '', now(),
      '{"provider":"email","providers":["email"]}', '{"full_name":"Kabir Shah"}', now(), now()),
    (officer_user_id, 'authenticated', 'authenticated', officer_user_id::text || '@notifications-test.invalid', '', now(),
      '{"provider":"email","providers":["email"]}', '{"full_name":"Dr. Meera Sharma"}', now(), now()),
    (responder_id, 'authenticated', 'authenticated', responder_id::text || '@notifications-test.invalid', '', now(),
      '{"provider":"email","providers":["email"]}', '{"full_name":"Priya Deshmukh"}', now(), now()),
    (admin_id, 'authenticated', 'authenticated', admin_id::text || '@notifications-test.invalid', '', now(),
      '{"provider":"email","providers":["email"]}', '{"full_name":"Vikram Menon"}', now(), now());

  update public.profiles set role = 'medical_officer' where id = officer_user_id;
  update public.profiles set role = 'responder' where id = responder_id;
  update public.profiles set role = 'admin' where id = admin_id;

  update public.profiles
  set created_at = clock_timestamp() + interval '1 day'
  where role = 'admin'
    and id <> admin_id;
  update public.profiles
  set created_at = clock_timestamp() - interval '1 minute'
  where id = admin_id;

  update public.responder_duty as duty
  set
    shift_start = clock_timestamp() + interval '1 day',
    shift_end = clock_timestamp() + interval '1 day 1 hour'
  where duty.shift_start <= clock_timestamp()
    and duty.shift_end > clock_timestamp()
    and duty.responder_id <> current_setting('campuscare.notifications.responder')::uuid;

  insert into public.departments (id, name)
  values (department_id, 'Notification Test Services');

  insert into public.officer_profiles (
    id, profile_id, department_id, designation, room_label
  )
  values (officer_id, officer_user_id, department_id, 'Medical Officer', 'Room 12');

  insert into public.campus_locations (id, name, zone)
  values (location_id, 'Notification Test Point', 'Central Campus');

  insert into public.availability_slots (
    id, officer_id, slot_start, slot_end, is_booked
  )
  values
    (
      booking_slot_id, officer_id,
      clock_timestamp() + interval '2 days',
      clock_timestamp() + interval '2 days 30 minutes',
      false
    ),
    (
      reschedule_slot_id, officer_id,
      clock_timestamp() + interval '3 days',
      clock_timestamp() + interval '3 days 30 minutes',
      false
    ),
    (
      reminder_slot_id, officer_id,
      clock_timestamp() + interval '4 hours',
      clock_timestamp() + interval '4 hours 30 minutes',
      false
    ),
    (
      reminder_outside_slot_id, officer_id,
      clock_timestamp() + interval '4 hours 1 second',
      clock_timestamp() + interval '4 hours 30 minutes 1 second',
      false
    );

  insert into public.responder_duty (
    responder_id, shift_start, shift_end, priority_order
  )
  values (
    responder_id,
    clock_timestamp() - interval '1 hour',
    clock_timestamp() + interval '4 hours',
    1
  );

  insert into public.escalation_rules (
    incident_type, level, ack_timeout_seconds, escalate_to_role
  )
  values (null, 1, 30, 'admin');

  insert into public.incidents (
    id, reporter_id, type, location_id, assigned_to, status, reported_at
  )
  values (
    escalated_incident_id,
    patient_id,
    'other',
    location_id,
    responder_id,
    'reported',
    clock_timestamp() - interval '2 minutes'
  );

  insert into public.sent_messages (
    recipient_user_id, destination_phone, message, label
  )
  values (
    patient_id,
    '+919876543210',
    'Campus coordination test message.',
    'Simulated SMS'
  );

  insert into public.notifications (user_id, type, title, body)
  values (
    other_patient_id,
    'system_alert',
    'Other account update',
    'This notification belongs to a different account.'
  );
end;
$setup$;$$, 'Assertion group: setup');

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  current_setting('campuscare.notifications.patient'),
  true
);
select set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub', current_setting('campuscare.notifications.patient'),
    'role', 'authenticated'
  )::text,
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select extensions.lives_ok($$do $appointment_event_tests$
declare
  booked public.appointments%rowtype;
  reminder public.appointments%rowtype;
  reminder_outside public.appointments%rowtype;
  retry_rejected boolean := false;
begin
  select * into booked
  from public.book_appointment(
    current_setting('campuscare.notifications.booking_slot')::uuid,
    'General consultation',
    null
  );

  perform set_config('campuscare.notifications.appointment', booked.id::text, true);

  if (
    select count(*) from public.notifications
    where user_id = auth.uid()
      and dedupe_key = 'appointment:' || booked.id::text || ':booked'
  ) <> 1
  then
    raise exception 'Booking did not create exactly one patient notification';
  end if;

  perform public.reschedule_patient_appointment(
    booked.id,
    current_setting('campuscare.notifications.reschedule_slot')::uuid
  );

  if (
    select count(*) from public.notifications
    where user_id = auth.uid()
      and dedupe_key like 'appointment:' || booked.id::text || ':rescheduled:%'
  ) <> 1
  then
    raise exception 'Rescheduling did not create exactly one notification';
  end if;

  begin
    perform public.reschedule_patient_appointment(
      booked.id,
      current_setting('campuscare.notifications.reschedule_slot')::uuid
    );
  exception when others then
    retry_rejected := true;
  end;
  if not retry_rejected then
    raise exception 'A repeated reschedule request was not rejected';
  end if;

  perform public.cancel_patient_appointment(booked.id);

  if (
    select count(*) from public.notifications
    where user_id = auth.uid()
      and dedupe_key = 'appointment:' || booked.id::text || ':cancelled'
  ) <> 1
    or (
      select is_booked
      from public.availability_slots
      where id = current_setting('campuscare.notifications.reschedule_slot')::uuid
    )
  then
    raise exception 'Cancellation notification or slot release is incorrect';
  end if;

  select * into reminder
  from public.book_appointment(
    current_setting('campuscare.notifications.reminder_slot')::uuid,
    'General consultation',
    null
  );
  select * into reminder_outside
  from public.book_appointment(
    current_setting('campuscare.notifications.reminder_outside_slot')::uuid,
    'General consultation',
    null
  );
  perform set_config('campuscare.notifications.reminder_appointment', reminder.id::text, true);
  perform set_config('campuscare.notifications.reminder_outside_appointment', reminder_outside.id::text, true);
end;
$appointment_event_tests$;$$, 'Assertion group: appointment_event_tests');

reset role;
set local role postgres;

select extensions.lives_ok($$do $queue_event_tests$
declare
  queue_date_value date := (timezone('Asia/Kolkata', clock_timestamp()))::date;
  near_notification_count integer;
begin
  insert into public.opd_queue_entries (
    id, patient_id, officer_id, queue_date, token_number, queue_order, status
  )
  values
    (
      current_setting('campuscare.notifications.queue_one')::uuid,
      current_setting('campuscare.notifications.patient')::uuid,
      current_setting('campuscare.notifications.officer')::uuid,
      queue_date_value, 1, 1, 'waiting'
    ),
    (
      current_setting('campuscare.notifications.queue_two')::uuid,
      current_setting('campuscare.notifications.other_patient')::uuid,
      current_setting('campuscare.notifications.officer')::uuid,
      queue_date_value, 2, 2, 'waiting'
    ),
    (
      current_setting('campuscare.notifications.queue_three_entry')::uuid,
      current_setting('campuscare.notifications.queue_three')::uuid,
      current_setting('campuscare.notifications.officer')::uuid,
      queue_date_value, 3, 3, 'waiting'
    ),
    (
      current_setting('campuscare.notifications.queue_four_entry')::uuid,
      current_setting('campuscare.notifications.queue_four')::uuid,
      current_setting('campuscare.notifications.officer')::uuid,
      queue_date_value, 4, 4, 'waiting'
    );

  select count(*) into near_notification_count
  from public.notifications
  where type = 'queue_near'
    and user_id = current_setting('campuscare.notifications.queue_three')::uuid
    and dedupe_key = 'queue:' || current_setting('campuscare.notifications.queue_three_entry') || ':two-away';

  if near_notification_count <> 1 then
    raise exception 'Queue position three did not receive exactly one two-away notification';
  end if;

  update public.opd_queue_entries
  set status = 'called'
  where id = current_setting('campuscare.notifications.queue_one')::uuid;

  update public.opd_queue_entries
  set status = 'called'
  where id = current_setting('campuscare.notifications.queue_one')::uuid;

  if (
    select count(*) from public.notifications
    where type = 'queue_called'
      and user_id = current_setting('campuscare.notifications.patient')::uuid
      and dedupe_key = 'queue:' || current_setting('campuscare.notifications.queue_one') || ':called'
  ) <> 1
    or (
      select count(*) from public.notifications
      where type = 'queue_near'
        and user_id = current_setting('campuscare.notifications.queue_four')::uuid
        and dedupe_key = 'queue:' || current_setting('campuscare.notifications.queue_four_entry') || ':two-away'
    ) <> 1
  then
    raise exception 'Queue call or changed-position notification was missing or duplicated';
  end if;
end;
$queue_event_tests$;$$, 'Assertion group: queue_event_tests');

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  current_setting('campuscare.notifications.patient'),
  true
);
select set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub', current_setting('campuscare.notifications.patient'),
    'role', 'authenticated'
  )::text,
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select extensions.lives_ok($$do $incident_report_tests$
declare
  incident_row record;
  retry_row record;
  reporter_notification_count integer;
begin
  select * into incident_row
  from public.report_patient_incident(
    'other',
    current_setting('campuscare.notifications.location')::uuid,
    null,
    null,
    null,
    null,
    gen_random_uuid()
  );
  perform set_config('campuscare.notifications.reported_incident', incident_row.incident_id::text, true);

  select * into retry_row
  from public.report_patient_incident(
    'other',
    current_setting('campuscare.notifications.location')::uuid,
    null,
    null,
    null,
    null,
    (
      select submission_key
      from public.incidents
      where id = incident_row.incident_id
    )
  );

  if retry_row.incident_id is distinct from incident_row.incident_id then
    raise exception 'Incident submission retry returned a different incident';
  end if;

end;
$incident_report_tests$;$$, 'Assertion group: incident_report_tests');

reset role;
set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  current_setting('campuscare.notifications.responder'),
  true
);
select set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub', current_setting('campuscare.notifications.responder'),
    'role', 'authenticated'
  )::text,
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select extensions.lives_ok($$do $incident_status_tests$
declare
  incident_id uuid := current_setting('campuscare.notifications.reported_incident')::uuid;
begin
  perform public.update_responder_incident_status(incident_id, 'acknowledged', null, null);
  perform public.update_responder_incident_status(incident_id, 'en_route', null, null);
  perform public.update_responder_incident_status(incident_id, 'on_scene', null, null);
  perform public.update_responder_incident_status(
    incident_id,
    'resolved',
    'handled_on_site',
    null
  );

end;
$incident_status_tests$;$$, 'Assertion group: incident_status_tests');

reset role;
set local role postgres;

select extensions.lives_ok($$do $reminder_tests$
declare
  reminder_appointment_id uuid := current_setting('campuscare.notifications.reminder_appointment')::uuid;
  outside_appointment_id uuid := current_setting('campuscare.notifications.reminder_outside_appointment')::uuid;
  reminder_slot_start timestamptz;
  outside_slot_start timestamptz;
  processed_count integer;
begin
  if (
    select count(*) from public.notifications
    where user_id = current_setting('campuscare.notifications.responder')::uuid
      and type = 'incident_reported'
      and link = '/emergency/' || current_setting('campuscare.notifications.reported_incident')
  ) <> 1 then
    raise exception 'Incident assignment did not produce one deep-linked notification';
  end if;

  if (
    select count(*) from public.notifications
    where user_id = current_setting('campuscare.notifications.patient')::uuid
      and dedupe_key = 'incident:' ||
        current_setting('campuscare.notifications.reported_incident') || ':acknowledged'
  ) <> 1
    or (
      select count(*) from public.notifications
      where user_id = current_setting('campuscare.notifications.patient')::uuid
        and dedupe_key = 'incident:' ||
          current_setting('campuscare.notifications.reported_incident') || ':resolved'
    ) <> 1
  then
    raise exception 'Reporter acknowledgement or resolution notification was missing or duplicated';
  end if;

  select slot.slot_start into reminder_slot_start
  from public.appointments as appointment
  join public.availability_slots as slot on slot.id = appointment.slot_id
  where appointment.id = reminder_appointment_id;

  select slot.slot_start into outside_slot_start
  from public.appointments as appointment
  join public.availability_slots as slot on slot.id = appointment.slot_id
  where appointment.id = outside_appointment_id;

  processed_count := public.process_appointment_reminders_at(
    reminder_slot_start - interval '60 minutes'
  );
  if processed_count <> 1 then
    raise exception 'The exact one-hour reminder boundary was not included';
  end if;

  if exists (
    select 1 from public.notifications
    where dedupe_key = 'appointment:' || outside_appointment_id::text || ':reminder'
  ) then
    raise exception 'An appointment more than one hour away received a reminder';
  end if;

  if public.process_appointment_reminders_at(
    reminder_slot_start - interval '60 minutes'
  ) <> 0 then
    raise exception 'A reminder retry was not idempotent';
  end if;

  if public.process_appointment_reminders_at(
    outside_slot_start - interval '60 minutes'
  ) <> 1 then
    raise exception 'The next exact one-hour boundary was not included';
  end if;

  if (
    select count(*) from public.notifications
    where dedupe_key = 'appointment:' || reminder_appointment_id::text || ':reminder'
  ) <> 1
  then
    raise exception 'A retried reminder created duplicate notification rows';
  end if;

  if not exists (
    select 1 from pg_locks
    where locktype = 'advisory'
      and pid = pg_backend_pid()
      and mode = 'ExclusiveLock'
      and granted
  ) then
    raise exception 'Reminder processing did not hold its transaction-scoped lock';
  end if;
end;
$reminder_tests$;$$, 'Assertion group: reminder_tests');

select extensions.lives_ok($$do $escalation_notification_tests$
declare
  escalated_id uuid := current_setting('campuscare.notifications.escalated_incident')::uuid;
  first_pass integer;
begin
  first_pass := public.process_escalations_at(clock_timestamp() + interval '31 seconds');
  if first_pass <> 1 then
    raise exception 'The overdue incident did not escalate once';
  end if;

  if public.process_escalations_at(clock_timestamp() + interval '31 seconds') <> 0 then
    raise exception 'A repeated escalation pass was not idempotent';
  end if;

  if (
    select count(*) from public.notifications
    where type = 'incident_escalated'
      and user_id = current_setting('campuscare.notifications.admin')::uuid
      and title = 'Campus incident escalated to you'
      and link = '/emergency/' || escalated_id::text
  ) <> 1
    or (
      select count(*) from public.notifications
      where type = 'incident_escalated'
        and user_id = current_setting('campuscare.notifications.responder')::uuid
        and title = 'Campus incident reassigned'
        and link = '/emergency/' || escalated_id::text
    ) <> 1
  then
    raise exception 'Escalation recipients did not receive exactly one deep-linked notification';
  end if;
end;
$escalation_notification_tests$;$$, 'Assertion group: escalation_notification_tests');

reset role;
set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  current_setting('campuscare.notifications.patient'),
  true
);
select set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub', current_setting('campuscare.notifications.patient'),
    'role', 'authenticated'
  )::text,
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select extensions.lives_ok($$do $notification_ownership_tests$
declare
  own_notification_id uuid;
  affected_rows integer;
  rejected boolean := false;
begin
  if exists (
    select 1 from public.notifications
    where user_id = current_setting('campuscare.notifications.other_patient')::uuid
  ) then
    raise exception 'A patient can read another user notification';
  end if;

  select id into own_notification_id
  from public.notifications
  where user_id = auth.uid()
    and read_at is null
  order by created_at
  limit 1;

  if own_notification_id is null then
    raise exception 'Notification ownership test requires an unread notification';
  end if;

  update public.notifications
  set read_at = clock_timestamp()
  where id = own_notification_id;

  if not exists (
    select 1 from public.notifications
    where id = own_notification_id
      and user_id = auth.uid()
      and read_at is not null
  ) then
    raise exception 'A user could not mark their own notification as read';
  end if;

  update public.notifications
  set read_at = clock_timestamp()
  where user_id = current_setting('campuscare.notifications.other_patient')::uuid;
  get diagnostics affected_rows = row_count;
  if affected_rows <> 0 then
    raise exception 'A patient changed another user read state';
  end if;

  begin
    update public.notifications
    set read_at = null
    where id = own_notification_id;
  exception when insufficient_privilege then
    rejected := true;
  end;
  if not rejected then
    raise exception 'A user was allowed to reset a notification read state';
  end if;

  rejected := false;
  begin
    update public.notifications
    set title = 'Changed title'
    where id = own_notification_id;
  exception when insufficient_privilege then
    rejected := true;
  end;
  if not rejected then
    raise exception 'A user was allowed to edit notification content';
  end if;
end;
$notification_ownership_tests$;$$, 'Assertion group: notification_ownership_tests');

reset role;
set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  current_setting('campuscare.notifications.responder'),
  true
);
select set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub', current_setting('campuscare.notifications.responder'),
    'role', 'authenticated'
  )::text,
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select extensions.lives_ok($$do $responder_sms_access_test$
begin
  if (select count(*) from public.sent_messages) <> 0 then
    raise exception 'A responder can read simulated SMS records';
  end if;
end;
$responder_sms_access_test$;$$, 'Assertion group: responder_sms_access_test');

reset role;
set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  current_setting('campuscare.notifications.admin'),
  true
);
select set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub', current_setting('campuscare.notifications.admin'),
    'role', 'authenticated'
  )::text,
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select extensions.lives_ok($$do $admin_sms_access_test$
begin
  if (select count(*) from public.sent_messages) <> 1 then
    raise exception 'An administrator cannot read the simulated SMS log';
  end if;

  if exists (
    select 1 from public.sent_messages
    where label <> 'Simulated SMS'
  ) then
    raise exception 'A simulated message record lacks the required label';
  end if;
end;
$admin_sms_access_test$;$$, 'Assertion group: admin_sms_access_test');

select * from extensions.finish();
rollback;

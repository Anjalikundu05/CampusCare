alter table public.notifications
  add column dedupe_key text;

create unique index notifications_dedupe_key_unique_idx
  on public.notifications (dedupe_key)
  where dedupe_key is not null;

alter table public.appointments
  add column reminder_sent_at timestamptz,
  add column notification_revision integer not null default 0,
  add constraint appointments_notification_revision_nonnegative
    check (notification_revision >= 0);

create index appointments_reminder_due_idx
  on public.appointments (reminder_sent_at, slot_id)
  where status = 'booked' and reminder_sent_at is null;

create table public.sent_messages (
  id uuid primary key default gen_random_uuid(),
  recipient_user_id uuid references public.profiles(id) on delete set null,
  destination_phone text not null,
  message text not null,
  label text not null default 'Simulated SMS',
  created_at timestamptz not null default clock_timestamp(),
  constraint sent_messages_phone_not_blank check (
    length(btrim(destination_phone)) > 0
  ),
  constraint sent_messages_message_not_blank check (length(btrim(message)) > 0),
  constraint sent_messages_label_simulated check (label = 'Simulated SMS')
);

create index sent_messages_created_at_idx
  on public.sent_messages (created_at desc);

alter table public.sent_messages enable row level security;
revoke all on table public.sent_messages from public, anon, authenticated;
grant select on table public.sent_messages to authenticated;
grant all on table public.sent_messages to service_role;

create policy sent_messages_admin_read
  on public.sent_messages for select to authenticated
  using (public.current_role() = 'admin');

drop policy if exists notifications_update_own on public.notifications;
create policy notifications_update_own
  on public.notifications for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and read_at is not null);

create or replace function public.guard_notification_read_state()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if current_user in ('postgres', 'service_role', 'supabase_admin') then
    return new;
  end if;

  if auth.uid() is null or old.user_id is distinct from auth.uid() then
    raise exception using
      message = 'Notification ownership required',
      errcode = '42501';
  end if;

  if to_jsonb(new) - 'read_at' is distinct from to_jsonb(old) - 'read_at'
    or old.read_at is not null
    or new.read_at is null
  then
    raise exception using
      message = 'Notifications may only be marked as read once',
      errcode = '42501';
  end if;

  return new;
end;
$$;

revoke all on function public.guard_notification_read_state()
  from public, anon, authenticated;

create trigger notifications_guard_read_state
  before update on public.notifications
  for each row execute function public.guard_notification_read_state();

create or replace function public.increment_appointment_notification_revision()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if old.slot_id is distinct from new.slot_id then
    new.notification_revision := old.notification_revision + 1;
  end if;
  return new;
end;
$$;

revoke all on function public.increment_appointment_notification_revision()
  from public, anon, authenticated;

create trigger appointments_notification_revision
  before update of slot_id on public.appointments
  for each row execute function public.increment_appointment_notification_revision();

create or replace function public.create_appointment_notifications()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_dedupe_key text;
  v_title text;
  v_body text;
  v_type public.notification_type;
begin
  if tg_op = 'INSERT' then
    v_dedupe_key := 'appointment:' || new.id::text || ':booked';
    v_type := 'appointment_booked';
    v_title := 'Appointment booked';
    v_body := 'Your campus health-service appointment is confirmed.';
  elsif old.status is distinct from new.status and new.status = 'cancelled' then
    update public.availability_slots
    set is_booked = false
    where id = old.slot_id;

    v_dedupe_key := 'appointment:' || new.id::text || ':cancelled';
    v_type := 'appointment_cancelled';
    v_title := 'Appointment cancelled';
    v_body := 'Your campus health-service appointment was cancelled.';
  elsif old.slot_id is distinct from new.slot_id then
    v_dedupe_key := 'appointment:' || new.id::text
      || ':rescheduled:' || new.notification_revision::text;
    v_type := 'appointment_rescheduled';
    v_title := 'Appointment rescheduled';
    v_body := 'Your campus health-service appointment time has changed.';
  else
    return new;
  end if;

  insert into public.notifications (
    user_id, type, title, body, link, dedupe_key
  )
  values (
    new.patient_id,
    v_type,
    v_title,
    v_body,
    '/patient?appointment=' || new.id::text || '#appointment-' || new.id::text,
    v_dedupe_key
  )
  on conflict (dedupe_key) where dedupe_key is not null do nothing;

  return new;
end;
$$;

revoke all on function public.create_appointment_notifications()
  from public, anon, authenticated;

create trigger appointments_notify_booked
  after insert on public.appointments
  for each row execute function public.create_appointment_notifications();

create trigger appointments_notify_updated
  after update of status, slot_id on public.appointments
  for each row execute function public.create_appointment_notifications();

create or replace function public.reschedule_patient_appointment(
  p_appointment_id uuid,
  p_new_slot_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_patient_id uuid := auth.uid();
  v_appointment public.appointments%rowtype;
  v_new_slot public.availability_slots%rowtype;
begin
  if v_patient_id is null then
    raise exception using message = 'Authentication required', errcode = '42501';
  end if;

  if not exists (
    select 1
    from public.profiles
    where id = v_patient_id
      and role = 'patient'
  ) then
    raise exception using message = 'Patient role required', errcode = '42501';
  end if;

  if p_appointment_id is null or p_new_slot_id is null then
    raise exception using message = 'Appointment and new slot are required', errcode = '22023';
  end if;

  select *
  into v_appointment
  from public.appointments
  where id = p_appointment_id
    and patient_id = v_patient_id
  for update;

  if not found or v_appointment.status <> 'booked' then
    raise exception using message = 'Appointment cannot be rescheduled', errcode = '42501';
  end if;

  if v_appointment.slot_id = p_new_slot_id then
    raise exception using message = 'Choose a different appointment time', errcode = '22023';
  end if;

  select *
  into v_new_slot
  from public.availability_slots
  where id = p_new_slot_id
    and officer_id = v_appointment.officer_id
  for update;

  if not found or v_new_slot.is_booked then
    raise exception using message = 'The selected appointment time is unavailable', errcode = 'P0001';
  end if;

  if v_new_slot.slot_start <= clock_timestamp() then
    raise exception using message = 'The selected appointment time has passed', errcode = '22023';
  end if;

  update public.availability_slots
  set is_booked = false
  where id = v_appointment.slot_id;

  update public.availability_slots
  set is_booked = true
  where id = v_new_slot.id;

  update public.appointments
  set slot_id = v_new_slot.id
  where id = v_appointment.id;

  return v_appointment.id;
end;
$$;

revoke all on function public.reschedule_patient_appointment(uuid, uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.reschedule_patient_appointment(uuid, uuid)
  to authenticated;

create or replace function public.create_queue_notifications()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_entry record;
begin
  if tg_op = 'UPDATE' and old.status is distinct from new.status
    and new.status = 'called'
  then
    insert into public.notifications (
      user_id, type, title, body, link, dedupe_key
    )
    values (
      new.patient_id,
      'queue_called',
      'Please proceed to the consultation room',
      'Your OPD queue entry has been called. Please follow the campus staff instructions.',
      '/patient/queue?entry=' || new.id::text,
      'queue:' || new.id::text || ':called'
    )
    on conflict (dedupe_key) where dedupe_key is not null do nothing;
  end if;

  for v_entry in
    select
      queued.id,
      queued.patient_id
    from (
      select
        entry.id,
        entry.patient_id,
        row_number() over (order by entry.token_number, entry.id) as queue_position
      from public.opd_queue_entries as entry
      where entry.officer_id = new.officer_id
        and entry.queue_date = new.queue_date
        and entry.status = 'waiting'
    ) as queued
    where queued.queue_position = 3
  loop
    insert into public.notifications (
      user_id, type, title, body, link, dedupe_key
    )
    values (
      v_entry.patient_id,
      'queue_near',
      'You are two queue positions away',
      'Two queue positions are ahead of you. Please stay nearby.',
      '/patient/queue?entry=' || v_entry.id::text,
      'queue:' || v_entry.id::text || ':two-away'
    )
    on conflict (dedupe_key) where dedupe_key is not null do nothing;
  end loop;

  return new;
end;
$$;

revoke all on function public.create_queue_notifications()
  from public, anon, authenticated;

create trigger opd_queue_notify_insert
  after insert on public.opd_queue_entries
  for each row execute function public.create_queue_notifications();

create trigger opd_queue_notify_status
  after update of status on public.opd_queue_entries
  for each row execute function public.create_queue_notifications();

create or replace function public.create_incident_reporter_notifications()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_type public.notification_type;
  v_title text;
  v_body text;
  v_key text;
begin
  if old.status is not distinct from new.status then
    return new;
  end if;

  if new.status = 'acknowledged' then
    v_type := 'incident_acknowledged';
    v_title := 'Your campus report has been acknowledged';
    v_body := 'A responder has acknowledged your campus report.';
    v_key := 'incident:' || new.id::text || ':acknowledged';
  elsif new.status = 'resolved' then
    v_type := 'incident_resolved';
    v_title := 'Your campus report is resolved';
    v_body := 'The response team has marked your campus report as resolved.';
    v_key := 'incident:' || new.id::text || ':resolved';
  else
    return new;
  end if;

  insert into public.notifications (
    user_id, type, title, body, link, dedupe_key
  )
  values (
    new.reporter_id,
    v_type,
    v_title,
    v_body,
    '/emergency/' || new.id::text,
    v_key
  )
  on conflict (dedupe_key) where dedupe_key is not null do nothing;

  return new;
end;
$$;

revoke all on function public.create_incident_reporter_notifications()
  from public, anon, authenticated;

create trigger incidents_notify_reporter
  after update of status on public.incidents
  for each row execute function public.create_incident_reporter_notifications();

create or replace function public.route_incident_notification_link()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_incident_id uuid;
begin
  if new.type = 'incident_reported' then
    select event.incident_id
    into v_incident_id
    from public.incident_events as event
    where event.event_type = 'assignment_changed'
      and event.meta ->> 'new_assignee_id' = new.user_id::text
      and event.created_at >= transaction_timestamp()
    order by event.created_at desc, event.id desc
    limit 1;

    if v_incident_id is null then
      select incident.id
      into v_incident_id
      from public.incidents as incident
      where incident.assigned_to = new.user_id
        and incident.status in ('reported', 'escalated')
      order by incident.reported_at desc, incident.id desc
      limit 1;
    end if;
  elsif new.type = 'incident_escalated' then
    select event.incident_id
    into v_incident_id
    from public.incident_events as event
    where event.event_type = 'escalated'
    order by event.created_at desc, event.id desc
    limit 1;
  end if;

  if v_incident_id is not null then
    new.link := '/emergency/' || v_incident_id::text;
  end if;

  return new;
end;
$$;

revoke all on function public.route_incident_notification_link()
  from public, anon, authenticated;

create trigger notifications_route_incident_link
  before insert on public.notifications
  for each row execute function public.route_incident_notification_link();

create or replace function public.process_appointment_reminders_at(
  p_now timestamptz
)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_jwt_role text := coalesce(
    current_setting('request.jwt.claim.role', true),
    ''
  );
  v_now timestamptz;
  v_appointment record;
  v_processed_count integer := 0;
begin
  if v_jwt_role <> 'service_role'
    and session_user not in ('postgres', 'supabase_admin')
  then
    raise exception using message = 'Service role required', errcode = '42501';
  end if;

  if not pg_try_advisory_xact_lock(
    hashtextextended('campuscare:appointment-reminders', 0)
  ) then
    return 0;
  end if;

  v_now := coalesce(p_now, clock_timestamp());

  for v_appointment in
    select
      appointment.id,
      appointment.patient_id,
      slot.slot_start
    from public.appointments as appointment
    join public.availability_slots as slot
      on slot.id = appointment.slot_id
    where appointment.status = 'booked'
      and appointment.reminder_sent_at is null
      and slot.slot_start > v_now
      and slot.slot_start > v_now + interval '59 minutes'
      and slot.slot_start <= v_now + interval '60 minutes'
    order by slot.slot_start, appointment.id
    for update of appointment skip locked
  loop
    update public.appointments
    set reminder_sent_at = v_now
    where id = v_appointment.id
      and reminder_sent_at is null;

    if found then
      insert into public.notifications (
        user_id, type, title, body, link, dedupe_key
      )
      values (
        v_appointment.patient_id,
        'appointment_reminder',
        'Appointment reminder',
        'Your campus health-service appointment begins in about one hour.',
        '/patient?appointment=' || v_appointment.id::text
          || '#appointment-' || v_appointment.id::text,
        'appointment:' || v_appointment.id::text || ':reminder'
      )
      on conflict (dedupe_key) where dedupe_key is not null do nothing;

      v_processed_count := v_processed_count + 1;
    end if;
  end loop;

  return v_processed_count;
end;
$$;

revoke all on function public.process_appointment_reminders_at(timestamptz)
  from public, anon, authenticated, service_role;
grant execute on function public.process_appointment_reminders_at(timestamptz)
  to service_role;

create or replace function public.process_appointment_reminders()
returns integer
language sql
security definer
set search_path = public, pg_temp
as $$
  select public.process_appointment_reminders_at(null);
$$;

revoke all on function public.process_appointment_reminders()
  from public, anon, authenticated, service_role;
grant execute on function public.process_appointment_reminders()
  to service_role;

do $$
begin
  if not exists (
    select 1
    from cron.job
    where jobname = 'campuscare-process-appointment-reminders'
      and database = current_database()
  ) then
    perform cron.schedule(
      'campuscare-process-appointment-reminders',
      '* * * * *',
      'select public.process_appointment_reminders();'
    );
  end if;
end;
$$;

do $$
declare
  app_table text;
begin
  for app_table in
    select unnest(array[
      'profiles',
      'departments',
      'officer_profiles',
      'availability_slots',
      'appointments',
      'opd_queue_entries',
      'campus_locations',
      'responder_duty',
      'incidents',
      'incident_events',
      'escalation_rules',
      'notifications',
      'audit_logs',
      'opd_token_counters'
    ]::text[])
  loop
    execute format(
      'alter table public.%I enable row level security',
      app_table
    );
  end loop;
end;
$$;

create or replace function public.current_role()
returns public.user_role
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select profile.role
  from public.profiles as profile
  where profile.id = auth.uid()
$$;

revoke all on function public.current_role() from public, anon;
grant execute on function public.current_role() to authenticated, service_role;

create or replace function public.prevent_self_role_change()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.role is distinct from old.role
    and public.current_role() is distinct from 'admin'
    and current_user not in ('postgres', 'service_role')
  then
    raise exception 'Users cannot change their own role';
  end if;

  return new;
end;
$$;

revoke all on function public.prevent_self_role_change() from public, anon, authenticated;

create trigger profiles_prevent_self_role_change
  before update of role on public.profiles
  for each row execute function public.prevent_self_role_change();

create or replace function public.guard_patient_appointment_insert()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  slot_is_booked boolean;
begin
  if public.current_role() = 'patient'
    and current_user not in ('postgres', 'service_role')
  then
    if new.patient_id is distinct from auth.uid() or new.status <> 'booked' then
      raise exception 'Patients may only create their own booked appointments';
    end if;

    select slot.is_booked
    into slot_is_booked
    from public.availability_slots as slot
    where slot.id = new.slot_id
      and slot.officer_id = new.officer_id
    for update;

    if not found or slot_is_booked is distinct from true then
      raise exception 'Appointment must use an available slot for the selected officer';
    end if;

    new.created_at := now();
  end if;

  return new;
end;
$$;

revoke all on function public.guard_patient_appointment_insert() from public, anon, authenticated;

create trigger appointments_guard_patient_insert
  before insert on public.appointments
  for each row execute function public.guard_patient_appointment_insert();

create or replace function public.guard_patient_appointment_update()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if public.current_role() = 'patient'
    and current_user not in ('postgres', 'service_role')
    and (
      new.status <> 'cancelled'
      or to_jsonb(new) - 'status' is distinct from to_jsonb(old) - 'status'
    )
  then
    raise exception 'Patients may only cancel their own appointments';
  end if;

  return new;
end;
$$;

revoke all on function public.guard_patient_appointment_update() from public, anon, authenticated;

create trigger appointments_guard_patient_update
  before update on public.appointments
  for each row execute function public.guard_patient_appointment_update();

create or replace function public.guard_incident_update()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if public.current_role() = 'responder'
    and current_user not in ('postgres', 'service_role')
    and to_jsonb(new) - 'status' is distinct from to_jsonb(old) - 'status'
  then
    raise exception 'Responders may only update incident status';
  end if;

  return new;
end;
$$;

revoke all on function public.guard_incident_update() from public, anon, authenticated;

create trigger incidents_guard_responder_update
  before update on public.incidents
  for each row execute function public.guard_incident_update();

create or replace function public.guard_patient_incident_insert()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if public.current_role() = 'patient'
    and current_user not in ('postgres', 'service_role')
  then
    if new.reporter_id is distinct from auth.uid() then
      raise exception 'Patients may only report incidents for themselves';
    end if;

    new.status := 'reported';
    new.assigned_to := null;
    new.acknowledged_at := null;
    new.arrived_at := null;
    new.resolved_at := null;
    new.escalation_level := 0;
    new.reported_at := now();
  end if;

  return new;
end;
$$;

revoke all on function public.guard_patient_incident_insert() from public, anon, authenticated;

create trigger incidents_guard_patient_insert
  before insert on public.incidents
  for each row execute function public.guard_patient_incident_insert();

create or replace view public.profile_directory as
select
  patient.id,
  patient.full_name,
  patient.college_id,
  patient.department_or_hostel
from public.profiles as patient
where patient.role = 'patient'
  and auth.uid() is not null
  and public.current_role() in ('medical_officer', 'opd_desk', 'responder')
  and (
    exists (
      select 1
      from public.appointments as appointment
      join public.officer_profiles as officer
        on officer.id = appointment.officer_id
      where appointment.patient_id = patient.id
        and officer.profile_id = auth.uid()
    )
    or (
      public.current_role() = 'opd_desk'
      and (
        exists (
          select 1
          from public.appointments as appointment
          join public.availability_slots as slot
            on slot.id = appointment.slot_id
          where appointment.patient_id = patient.id
            and (timezone('Asia/Kolkata', slot.slot_start))::date =
                (timezone('Asia/Kolkata', now()))::date
        )
        or exists (
          select 1
          from public.opd_queue_entries as queue_entry
          where queue_entry.patient_id = patient.id
            and queue_entry.queue_date =
                (timezone('Asia/Kolkata', now()))::date
        )
      )
    )
    or exists (
      select 1
      from public.opd_queue_entries as queue_entry
      join public.officer_profiles as officer
        on officer.id = queue_entry.officer_id
      where queue_entry.patient_id = patient.id
        and officer.profile_id = auth.uid()
    )
    or exists (
      select 1
      from public.incidents as incident
      where incident.reporter_id = patient.id
        and incident.assigned_to = auth.uid()
    )
  );

revoke all on public.profile_directory from public, anon, authenticated;
grant select on public.profile_directory to authenticated;

create or replace view public.queue_board as
select
  queue_entry.token_number,
  queue_entry.status,
  officer.room_label as officer_room
from public.opd_queue_entries as queue_entry
join public.officer_profiles as officer
  on officer.id = queue_entry.officer_id
where queue_entry.queue_date = (timezone('Asia/Kolkata', now()))::date;

revoke all on public.queue_board from public, anon, authenticated;
grant select on public.queue_board to anon, authenticated;

revoke all on table
  public.profiles,
  public.departments,
  public.officer_profiles,
  public.availability_slots,
  public.appointments,
  public.opd_queue_entries,
  public.campus_locations,
  public.responder_duty,
  public.incidents,
  public.incident_events,
  public.escalation_rules,
  public.notifications,
  public.audit_logs,
  public.opd_token_counters
from public, anon, authenticated;

grant select, update on table public.profiles to authenticated;

grant select, insert, update, delete
  on table public.departments, public.campus_locations
  to authenticated;

grant select, insert, update, delete
  on table public.officer_profiles, public.availability_slots
  to authenticated;

grant select, insert, update, delete on table public.appointments to authenticated;

grant select, insert, update, delete
  on table public.opd_queue_entries
  to authenticated;

grant select, insert on table public.incidents to authenticated;
grant update (status) on table public.incidents to authenticated;
grant select on table public.incident_events to authenticated;

grant select, insert, update, delete
  on table public.responder_duty, public.escalation_rules
  to authenticated;

grant select on table public.notifications to authenticated;
grant update (read_at) on table public.notifications to authenticated;
grant select on table public.audit_logs to authenticated;

grant all on table
  public.profiles,
  public.departments,
  public.officer_profiles,
  public.availability_slots,
  public.appointments,
  public.opd_queue_entries,
  public.campus_locations,
  public.responder_duty,
  public.incidents,
  public.incident_events,
  public.escalation_rules,
  public.notifications,
  public.audit_logs,
  public.opd_token_counters
to service_role;

drop policy if exists profiles_read_own_or_admin on public.profiles;
create policy profiles_read_own_or_admin
  on public.profiles for select to authenticated
  using (id = auth.uid() or public.current_role() = 'admin');

drop policy if exists profiles_update_own_or_admin on public.profiles;
create policy profiles_update_own_or_admin
  on public.profiles for update to authenticated
  using (id = auth.uid() or public.current_role() = 'admin')
  with check (id = auth.uid() or public.current_role() = 'admin');

drop policy if exists departments_read_authenticated on public.departments;
create policy departments_read_authenticated
  on public.departments for select to authenticated
  using (auth.uid() is not null);

drop policy if exists departments_admin_all on public.departments;
create policy departments_admin_all
  on public.departments for all to authenticated
  using (public.current_role() = 'admin')
  with check (public.current_role() = 'admin');

drop policy if exists campus_locations_read_authenticated on public.campus_locations;
create policy campus_locations_read_authenticated
  on public.campus_locations for select to authenticated
  using (auth.uid() is not null);

drop policy if exists campus_locations_admin_all on public.campus_locations;
create policy campus_locations_admin_all
  on public.campus_locations for all to authenticated
  using (public.current_role() = 'admin')
  with check (public.current_role() = 'admin');

drop policy if exists officer_profiles_read_authenticated on public.officer_profiles;
create policy officer_profiles_read_authenticated
  on public.officer_profiles for select to authenticated
  using (auth.uid() is not null);

drop policy if exists officer_profiles_admin_all on public.officer_profiles;
create policy officer_profiles_admin_all
  on public.officer_profiles for all to authenticated
  using (public.current_role() = 'admin')
  with check (public.current_role() = 'admin');

drop policy if exists availability_slots_read_authenticated on public.availability_slots;
create policy availability_slots_read_authenticated
  on public.availability_slots for select to authenticated
  using (auth.uid() is not null);

drop policy if exists availability_slots_officer_write_own on public.availability_slots;
create policy availability_slots_officer_write_own
  on public.availability_slots for all to authenticated
  using (
    public.current_role() = 'medical_officer'
    and exists (
      select 1
      from public.officer_profiles as officer
      where officer.id = availability_slots.officer_id
        and officer.profile_id = auth.uid()
    )
  )
  with check (
    public.current_role() = 'medical_officer'
    and exists (
      select 1
      from public.officer_profiles as officer
      where officer.id = availability_slots.officer_id
        and officer.profile_id = auth.uid()
    )
  );

drop policy if exists availability_slots_admin_all on public.availability_slots;
create policy availability_slots_admin_all
  on public.availability_slots for all to authenticated
  using (public.current_role() = 'admin')
  with check (public.current_role() = 'admin');

drop policy if exists appointments_patient_read_own on public.appointments;
create policy appointments_patient_read_own
  on public.appointments for select to authenticated
  using (patient_id = auth.uid());

drop policy if exists appointments_officer_read_own on public.appointments;
create policy appointments_officer_read_own
  on public.appointments for select to authenticated
  using (
    exists (
      select 1
      from public.officer_profiles as officer
      where officer.id = appointments.officer_id
        and officer.profile_id = auth.uid()
    )
  );

drop policy if exists appointments_desk_read_today on public.appointments;
create policy appointments_desk_read_today
  on public.appointments for select to authenticated
  using (
    public.current_role() = 'opd_desk'
    and exists (
      select 1
      from public.availability_slots as slot
      where slot.id = appointments.slot_id
        and (timezone('Asia/Kolkata', slot.slot_start))::date =
            (timezone('Asia/Kolkata', now()))::date
    )
  );

drop policy if exists appointments_patient_create_own on public.appointments;
create policy appointments_patient_create_own
  on public.appointments for insert to authenticated
  with check (
    public.current_role() = 'patient'
    and patient_id = auth.uid()
  );

drop policy if exists appointments_patient_cancel_own on public.appointments;
create policy appointments_patient_cancel_own
  on public.appointments for update to authenticated
  using (
    public.current_role() = 'patient'
    and patient_id = auth.uid()
    and status in ('booked', 'checked_in')
  )
  with check (
    public.current_role() = 'patient'
    and patient_id = auth.uid()
    and status = 'cancelled'
  );

drop policy if exists appointments_admin_all on public.appointments;
create policy appointments_admin_all
  on public.appointments for all to authenticated
  using (public.current_role() = 'admin')
  with check (public.current_role() = 'admin');

drop policy if exists opd_queue_entries_patient_read_own on public.opd_queue_entries;
create policy opd_queue_entries_patient_read_own
  on public.opd_queue_entries for select to authenticated
  using (patient_id = auth.uid());

drop policy if exists opd_queue_entries_officer_read_own on public.opd_queue_entries;
create policy opd_queue_entries_officer_read_own
  on public.opd_queue_entries for select to authenticated
  using (
    exists (
      select 1
      from public.officer_profiles as officer
      where officer.id = opd_queue_entries.officer_id
        and officer.profile_id = auth.uid()
    )
  );

drop policy if exists opd_queue_entries_desk_all on public.opd_queue_entries;
create policy opd_queue_entries_desk_all
  on public.opd_queue_entries for all to authenticated
  using (public.current_role() = 'opd_desk')
  with check (public.current_role() = 'opd_desk');

drop policy if exists opd_queue_entries_admin_all on public.opd_queue_entries;
create policy opd_queue_entries_admin_all
  on public.opd_queue_entries for all to authenticated
  using (public.current_role() = 'admin')
  with check (public.current_role() = 'admin');

drop policy if exists incidents_patient_read_own on public.incidents;
create policy incidents_patient_read_own
  on public.incidents for select to authenticated
  using (reporter_id = auth.uid());

drop policy if exists incidents_patient_create_own on public.incidents;
create policy incidents_patient_create_own
  on public.incidents for insert to authenticated
  with check (
    public.current_role() = 'patient'
    and reporter_id = auth.uid()
  );

drop policy if exists incidents_assigned_responder_read on public.incidents;
create policy incidents_assigned_responder_read
  on public.incidents for select to authenticated
  using (
    public.current_role() = 'responder'
    and assigned_to = auth.uid()
  );

drop policy if exists incidents_assigned_responder_update on public.incidents;
create policy incidents_assigned_responder_update
  on public.incidents for update to authenticated
  using (
    public.current_role() = 'responder'
    and assigned_to = auth.uid()
  )
  with check (
    public.current_role() = 'responder'
    and assigned_to = auth.uid()
  );

drop policy if exists incidents_admin_all on public.incidents;
create policy incidents_admin_all
  on public.incidents for all to authenticated
  using (public.current_role() = 'admin')
  with check (public.current_role() = 'admin');

drop policy if exists incident_events_read_parent on public.incident_events;
create policy incident_events_read_parent
  on public.incident_events for select to authenticated
  using (
    exists (
      select 1
      from public.incidents as incident
      where incident.id = incident_events.incident_id
    )
  );

drop policy if exists responder_duty_responder_read_own on public.responder_duty;
create policy responder_duty_responder_read_own
  on public.responder_duty for select to authenticated
  using (
    public.current_role() = 'responder'
    and responder_id = auth.uid()
  );

drop policy if exists responder_duty_admin_all on public.responder_duty;
create policy responder_duty_admin_all
  on public.responder_duty for all to authenticated
  using (public.current_role() = 'admin')
  with check (public.current_role() = 'admin');

drop policy if exists escalation_rules_responder_read on public.escalation_rules;
create policy escalation_rules_responder_read
  on public.escalation_rules for select to authenticated
  using (public.current_role() = 'responder');

drop policy if exists escalation_rules_admin_all on public.escalation_rules;
create policy escalation_rules_admin_all
  on public.escalation_rules for all to authenticated
  using (public.current_role() = 'admin')
  with check (public.current_role() = 'admin');

drop policy if exists notifications_read_own on public.notifications;
create policy notifications_read_own
  on public.notifications for select to authenticated
  using (user_id = auth.uid());

drop policy if exists notifications_update_own on public.notifications;
create policy notifications_update_own
  on public.notifications for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists audit_logs_admin_read on public.audit_logs;
create policy audit_logs_admin_read
  on public.audit_logs for select to authenticated
  using (public.current_role() = 'admin');

revoke all on function public.prevent_self_role_change() from public, anon, authenticated;
revoke all on function public.guard_patient_appointment_insert() from public, anon, authenticated;
revoke all on function public.guard_patient_appointment_update() from public, anon, authenticated;
revoke all on function public.guard_incident_update() from public, anon, authenticated;
revoke all on function public.guard_patient_incident_insert() from public, anon, authenticated;

-- Prompt 8: additive OPD queue operations

create or replace function public.appointment_check_in_before_minutes()
returns integer
language plpgsql
stable
set search_path = pg_catalog
as $$
declare
  v_value text := current_setting(
    'campuscare.appointment_check_in_before_minutes',
    true
  );
begin
  if v_value ~ '^[0-9]{1,3}$'
    and v_value::integer between 0 and 180
  then
    return v_value::integer;
  end if;
  return 30;
end;
$$;

revoke all on function public.appointment_check_in_before_minutes()
  from public, anon, authenticated, service_role;
grant execute on function public.appointment_check_in_before_minutes()
  to authenticated;

create or replace function public.appointment_check_in_after_minutes()
returns integer
language plpgsql
stable
set search_path = pg_catalog
as $$
declare
  v_value text := current_setting(
    'campuscare.appointment_check_in_after_minutes',
    true
  );
begin
  if v_value ~ '^[0-9]{1,3}$'
    and v_value::integer between 0 and 180
  then
    return v_value::integer;
  end if;
  return 15;
end;
$$;

revoke all on function public.appointment_check_in_after_minutes()
  from public, anon, authenticated, service_role;
grant execute on function public.appointment_check_in_after_minutes()
  to authenticated;

create or replace function public.check_in_opd_appointment(
  p_appointment_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_role public.user_role;
  v_appointment public.appointments%rowtype;
  v_slot public.availability_slots%rowtype;
  v_queue_id uuid;
  v_queue_date date := (timezone('Asia/Kolkata', clock_timestamp()))::date;
  v_token_number integer;
  v_queue_order bigint;
begin
  if v_user_id is null then
    raise exception using message = 'Authentication required', errcode = '42501';
  end if;

  select profile.role into v_role
  from public.profiles as profile
  where profile.id = v_user_id;

  if v_role::text not in ('patient', 'opd_desk')
  then
    raise exception using message = 'Patient or OPD desk role required', errcode = '42501';
  end if;

  if p_appointment_id is null then
    raise exception using message = 'Appointment is required', errcode = '22023';
  end if;

  select appointment.*
  into v_appointment
  from public.appointments as appointment
  where appointment.id = p_appointment_id
  for update;

  if not found then
    raise exception using message = 'Appointment is unavailable', errcode = 'P0001';
  end if;

  select slot.*
  into v_slot
  from public.availability_slots as slot
  where slot.id = v_appointment.slot_id
  for update;

  if not found then
    raise exception using message = 'Appointment slot is unavailable', errcode = 'P0001';
  end if;

  if v_role = 'patient' and v_appointment.patient_id <> v_user_id then
    raise exception using message = 'You can only check in to your own appointment', errcode = '42501';
  end if;

  if (timezone('Asia/Kolkata', v_slot.slot_start))::date <> v_queue_date then
    raise exception using message = 'Appointment is not scheduled for today', errcode = 'P0001';
  end if;

  if clock_timestamp() < v_slot.slot_start
    - make_interval(mins => public.appointment_check_in_before_minutes())
    or clock_timestamp() > v_slot.slot_start
    + make_interval(mins => public.appointment_check_in_after_minutes())
  then
    raise exception using message = 'Appointment check-in window is closed', errcode = 'P0001';
  end if;

  select entry.id into v_queue_id
  from public.opd_queue_entries as entry
  where entry.appointment_id = v_appointment.id
  limit 1;

  if v_queue_id is not null then
    return v_queue_id;
  end if;

  if v_appointment.status <> 'booked' then
    raise exception using message = 'Appointment cannot be checked in', errcode = 'P0001';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended(
      'campuscare:opd-queue:' || v_appointment.officer_id::text || ':' || v_queue_date::text,
      0
    )
  );

  v_token_number := public.next_token(v_appointment.officer_id);

  select coalesce(max(entry.queue_order), 0) + 1
  into v_queue_order
  from public.opd_queue_entries as entry
  where entry.officer_id = v_appointment.officer_id
    and entry.queue_date = v_queue_date;

  insert into public.opd_queue_entries (
    appointment_id, patient_id, officer_id, queue_date, token_number,
    queue_order, status, checked_in_at
  )
  values (
    v_appointment.id, v_appointment.patient_id, v_appointment.officer_id,
    v_queue_date, v_token_number, v_queue_order, 'waiting', clock_timestamp()
  )
  returning id into v_queue_id;

  update public.appointments
  set status = 'checked_in'
  where id = v_appointment.id;

  return v_queue_id;
end;
$$;

revoke all on function public.check_in_opd_appointment(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.check_in_opd_appointment(uuid) to authenticated;

create or replace function public.add_walk_in_opd_queue(
  p_officer_id uuid,
  p_patient_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_role public.user_role;
  v_queue_date date := (timezone('Asia/Kolkata', clock_timestamp()))::date;
  v_token_number integer;
  v_queue_order bigint;
  v_entry_id uuid;
begin
  select profile.role into v_role
  from public.profiles as profile
  where profile.id = v_user_id;

  if v_role is distinct from 'opd_desk'::public.user_role then
    raise exception using message = 'OPD desk role required', errcode = '42501';
  end if;
  if p_officer_id is null or p_patient_id is null then
    raise exception using message = 'Officer and patient are required', errcode = '22023';
  end if;
  if not exists (
    select 1 from public.officer_profiles where id = p_officer_id
  ) or not exists (
    select 1 from public.profiles
    where id = p_patient_id and role = 'patient'
  ) then
    raise exception using message = 'Officer or patient is unavailable', errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.opd_queue_entries
    where patient_id = p_patient_id
      and officer_id = p_officer_id
      and queue_date = v_queue_date
      and status in ('waiting', 'called', 'in_consult')
  ) then
    raise exception using message = 'Patient is already active in this queue', errcode = 'P0001';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended(
      'campuscare:opd-queue:' || p_officer_id::text || ':' || v_queue_date::text,
      0
    )
  );
  v_token_number := public.next_token(p_officer_id);
  select coalesce(max(queue_order), 0) + 1
  into v_queue_order
  from public.opd_queue_entries
  where officer_id = p_officer_id and queue_date = v_queue_date;

  insert into public.opd_queue_entries (
    patient_id, officer_id, queue_date, token_number, queue_order,
    status, checked_in_at
  )
  values (
    p_patient_id, p_officer_id, v_queue_date, v_token_number,
    v_queue_order, 'waiting', clock_timestamp()
  )
  returning id into v_entry_id;

  return v_entry_id;
end;
$$;

revoke all on function public.add_walk_in_opd_queue(uuid, uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.add_walk_in_opd_queue(uuid, uuid) to authenticated;

create or replace function public.call_next_opd_queue(
  p_officer_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_role public.user_role;
  v_officer_id uuid := p_officer_id;
  v_entry public.opd_queue_entries%rowtype;
  v_queue_date date := (timezone('Asia/Kolkata', clock_timestamp()))::date;
begin
  select profile.role into v_role
  from public.profiles as profile
  where profile.id = v_user_id;

  if v_role = 'medical_officer' then
    select officer.id into v_officer_id
    from public.officer_profiles as officer
    where officer.profile_id = v_user_id;
  elsif v_role is distinct from 'opd_desk' then
    raise exception using message = 'Officer or OPD desk role required', errcode = '42501';
  elsif v_officer_id is null then
    raise exception using message = 'Officer is required', errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended(
      'campuscare:opd-queue:' || v_officer_id::text || ':' || v_queue_date::text,
      0
    )
  );

  select entry.*
  into v_entry
  from public.opd_queue_entries as entry
  where entry.officer_id = v_officer_id
    and entry.queue_date = v_queue_date
    and entry.status = 'waiting'
  order by entry.queue_order, entry.token_number
  limit 1
  for update;

  if not found then
    raise exception using message = 'No waiting patient in this queue', errcode = 'P0001';
  end if;

  update public.opd_queue_entries
  set status = 'called', called_at = clock_timestamp()
  where id = v_entry.id;

  return v_entry.id;
end;
$$;

revoke all on function public.call_next_opd_queue(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.call_next_opd_queue(uuid) to authenticated;

create or replace function public.recall_opd_queue_entry(
  p_entry_id uuid
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_role public.user_role;
  v_entry public.opd_queue_entries%rowtype;
begin
  select profile.role into v_role
  from public.profiles as profile
  where profile.id = v_user_id;
  if v_role::text not in ('medical_officer', 'opd_desk') then
    raise exception using message = 'Officer or OPD desk role required', errcode = '42501';
  end if;
  select entry.* into v_entry
  from public.opd_queue_entries as entry
  where entry.id = p_entry_id
  for update;
  if not found then
    raise exception using message = 'Queue entry is unavailable', errcode = 'P0001';
  end if;
  if v_role = 'medical_officer' and not exists (
    select 1 from public.officer_profiles
    where id = v_entry.officer_id and profile_id = v_user_id
  ) then
    raise exception using message = 'This queue entry belongs to another officer', errcode = '42501';
  end if;

  update public.opd_queue_entries
  set status = 'called', called_at = clock_timestamp()
  where id = v_entry.id;
end;
$$;

revoke all on function public.recall_opd_queue_entry(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.recall_opd_queue_entry(uuid) to authenticated;

create or replace view public.queue_board as
select
  queue_entry.token_number,
  queue_entry.status,
  officer.room_label as officer_room
from public.opd_queue_entries as queue_entry
join public.officer_profiles as officer
  on officer.id = queue_entry.officer_id
where queue_entry.queue_date = (timezone('Asia/Kolkata', now()))::date
  and queue_entry.status in ('waiting', 'called', 'in_consult');

revoke all on public.queue_board from public, anon, authenticated;
grant select on public.queue_board to anon, authenticated;

create or replace function public.get_patient_dashboard_queue()
returns table (
  entry_id uuid,
  token_number integer,
  status public.queue_status,
  queue_date date,
  department text,
  room_location text,
  officer_display_name text,
  queue_position integer,
  estimated_wait_minutes integer
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_patient_id uuid := auth.uid();
begin
  if v_patient_id is null then
    raise exception 'Authentication required';
  end if;
  if not exists (
    select 1
    from public.profiles as profile
    where profile.id = v_patient_id
      and profile.role = 'patient'
  ) then
    raise exception 'Patient role required';
  end if;

  return query
  with active_entry as (
    select
      queue_entry.id,
      queue_entry.officer_id,
      queue_entry.queue_date,
      queue_entry.token_number,
      queue_entry.queue_order,
      queue_entry.status
    from public.opd_queue_entries as queue_entry
    where queue_entry.patient_id = v_patient_id
      and queue_entry.queue_date = (timezone('Asia/Kolkata', now()))::date
      and queue_entry.status in ('waiting', 'called', 'in_consult')
    order by queue_entry.queue_order, queue_entry.token_number
    limit 1
  )
  select
    active.id,
    active.token_number,
    active.status,
    active.queue_date,
    department.name,
    officer.room_label,
    officer_profile.full_name,
    case
      when active.status = 'waiting' then (
        select count(*)::integer
        from public.opd_queue_entries as ahead
        where ahead.officer_id = active.officer_id
          and ahead.queue_date = active.queue_date
          and ahead.status = 'waiting'
          and (
            ahead.queue_order < active.queue_order
            or (ahead.queue_order = active.queue_order and ahead.token_number < active.token_number)
          )
      ) + 1
      else 0
    end,
    case
      when active.status = 'waiting' and history.average_service_minutes is not null
        then round(
          greatest(
            (
              select count(*)::numeric
              from public.opd_queue_entries as ahead
              where ahead.officer_id = active.officer_id
                and ahead.queue_date = active.queue_date
                and ahead.status = 'waiting'
                and (
                  ahead.queue_order < active.queue_order
                  or (ahead.queue_order = active.queue_order and ahead.token_number < active.token_number)
                )
            ),
            0
          ) * history.average_service_minutes
        )::integer
      else null
    end
  from active_entry as active
  join public.officer_profiles as officer
    on officer.id = active.officer_id
  join public.departments as department
    on department.id = officer.department_id
  join public.profiles as officer_profile
    on officer_profile.id = officer.profile_id
  left join lateral (
    select avg(
      extract(epoch from (completed.completed_at - completed.called_at)) / 60
    ) as average_service_minutes
    from public.opd_queue_entries as completed
    where completed.officer_id = active.officer_id
      and completed.queue_date >= (timezone('Asia/Kolkata', now()))::date - 30
      and completed.status = 'done'
      and completed.called_at is not null
      and completed.completed_at > completed.called_at
  ) as history on true;
end;
$$;

revoke all on function public.get_patient_dashboard_queue()
  from public, anon, authenticated, service_role;
grant execute on function public.get_patient_dashboard_queue()
  to authenticated;

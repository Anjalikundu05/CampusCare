alter table public.opd_queue_entries
  add column queue_order bigint;

with ranked_entries as (
  select
    id,
    row_number() over (
      partition by officer_id, queue_date
      order by token_number, id
    ) as queue_order
  from public.opd_queue_entries
)
update public.opd_queue_entries as entry
set queue_order = ranked_entries.queue_order
from ranked_entries
where ranked_entries.id = entry.id;

alter table public.opd_queue_entries
  alter column queue_order set not null;

create unique index opd_queue_entries_order_unique_idx
  on public.opd_queue_entries (officer_id, queue_date, queue_order);

create or replace function public.update_officer_appointment_status(
  p_appointment_id uuid,
  p_target_status text
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_role public.user_role;
  v_appointment public.appointments%rowtype;
  v_slot_start timestamptz;
begin
  if v_user_id is null then
    raise exception using message = 'Authentication required', errcode = '42501';
  end if;

  select profile.role
  into v_role
  from public.profiles as profile
  where profile.id = v_user_id;

  if v_role is distinct from 'medical_officer'::public.user_role then
    raise exception using message = 'Medical officer role required', errcode = '42501';
  end if;

  if p_appointment_id is null
    or p_target_status is null
    or p_target_status not in ('completed', 'no_show')
  then
    raise exception using message = 'Unsupported appointment action', errcode = '22023';
  end if;

  select appointment.*
  into v_appointment
  from public.appointments as appointment
  join public.officer_profiles as officer
    on officer.id = appointment.officer_id
   and officer.profile_id = v_user_id
  where appointment.id = p_appointment_id
  for update of appointment;

  select slot.slot_start
  into v_slot_start
  from public.availability_slots as slot
  where slot.id = v_appointment.slot_id;

  if not found then
    raise exception using message = 'Appointment is unavailable to this officer', errcode = '42501';
  end if;

  if p_target_status = 'completed' and v_appointment.status <> 'checked_in' then
    raise exception using message = 'Only checked-in appointments can be completed', errcode = 'P0001';
  end if;

  if p_target_status = 'no_show'
    and (
      v_appointment.status not in ('booked', 'checked_in')
      or v_slot_start > clock_timestamp()
    )
  then
    raise exception using message = 'This appointment cannot be marked as a no-show', errcode = 'P0001';
  end if;

  update public.appointments
  set status = p_target_status::public.appointment_status
  where id = v_appointment.id;

  update public.opd_queue_entries
  set
    status = case
      when p_target_status = 'completed' then 'done'::public.queue_status
      else 'skipped'::public.queue_status
    end,
    called_at = case
      when p_target_status = 'completed' then coalesce(called_at, clock_timestamp())
      else called_at
    end,
    completed_at = clock_timestamp()
  where appointment_id = v_appointment.id
    and status in ('waiting', 'called', 'in_consult');
end;
$$;

revoke all on function public.update_officer_appointment_status(uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function public.update_officer_appointment_status(uuid, text)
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
  v_slot_start timestamptz;
  v_queue_id uuid;
  v_queue_date date := (timezone('Asia/Kolkata', clock_timestamp()))::date;
  v_token_number integer;
  v_queue_order bigint;
begin
  if v_user_id is null then
    raise exception using message = 'Authentication required', errcode = '42501';
  end if;

  select profile.role
  into v_role
  from public.profiles as profile
  where profile.id = v_user_id;

  if v_role is distinct from 'opd_desk'::public.user_role then
    raise exception using message = 'OPD desk role required', errcode = '42501';
  end if;

  if p_appointment_id is null then
    raise exception using message = 'Appointment is required', errcode = '22023';
  end if;

  select appointment.*
  into v_appointment
  from public.appointments as appointment
  where appointment.id = p_appointment_id
  for update of appointment;

  select slot.slot_start
  into v_slot_start
  from public.availability_slots as slot
  where slot.id = v_appointment.slot_id;

  if not found
    or v_slot_start < (v_queue_date::timestamp at time zone 'Asia/Kolkata')
    or v_slot_start >= ((v_queue_date + 1)::timestamp at time zone 'Asia/Kolkata')
  then
    raise exception using message = 'Appointment is not scheduled for today', errcode = 'P0001';
  end if;

  select entry.id
  into v_queue_id
  from public.opd_queue_entries as entry
  where entry.appointment_id = v_appointment.id
    and entry.queue_date = v_queue_date;

  if v_queue_id is not null and v_appointment.status = 'checked_in' then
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
    appointment_id,
    patient_id,
    officer_id,
    queue_date,
    token_number,
    queue_order,
    status,
    checked_in_at
  )
  values (
    v_appointment.id,
    v_appointment.patient_id,
    v_appointment.officer_id,
    v_queue_date,
    v_token_number,
    v_queue_order,
    'waiting',
    clock_timestamp()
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
grant execute on function public.check_in_opd_appointment(uuid)
  to authenticated;

create or replace function public.update_opd_queue_status(
  p_entry_id uuid,
  p_target_status text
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
  if v_user_id is null then
    raise exception using message = 'Authentication required', errcode = '42501';
  end if;

  select profile.role
  into v_role
  from public.profiles as profile
  where profile.id = v_user_id;

  if v_role is distinct from 'opd_desk'::public.user_role then
    raise exception using message = 'OPD desk role required', errcode = '42501';
  end if;

  if p_entry_id is null
    or p_target_status is null
    or p_target_status not in ('called', 'in_consult', 'done', 'skipped')
  then
    raise exception using message = 'Unsupported queue action', errcode = '22023';
  end if;

  select entry.*
  into v_entry
  from public.opd_queue_entries as entry
  where entry.id = p_entry_id
    and entry.queue_date = (timezone('Asia/Kolkata', clock_timestamp()))::date
  for update;

  if not found then
    raise exception using message = 'Queue entry is unavailable', errcode = '42501';
  end if;

  if not (
    (v_entry.status = 'waiting' and p_target_status in ('called', 'skipped'))
    or (v_entry.status = 'called' and p_target_status in ('in_consult', 'skipped'))
    or (v_entry.status = 'in_consult' and p_target_status in ('done', 'skipped'))
  ) then
    raise exception using message = 'Queue status changed or action is not allowed', errcode = 'P0001';
  end if;

  update public.opd_queue_entries
  set
    status = p_target_status::public.queue_status,
    called_at = case
      when p_target_status = 'called' then clock_timestamp()
      else called_at
    end,
    completed_at = case
      when p_target_status in ('done', 'skipped') then clock_timestamp()
      else completed_at
    end
  where id = v_entry.id;

  if v_entry.appointment_id is not null and p_target_status in ('done', 'skipped') then
    update public.appointments
    set status = case
      when p_target_status = 'done' then 'completed'::public.appointment_status
      else 'no_show'::public.appointment_status
    end
    where id = v_entry.appointment_id
      and status = 'checked_in';
  end if;
end;
$$;

revoke all on function public.update_opd_queue_status(uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function public.update_opd_queue_status(uuid, text)
  to authenticated;

create or replace function public.reorder_opd_queue_entry(
  p_entry_id uuid,
  p_direction text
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
  v_neighbor public.opd_queue_entries%rowtype;
  v_temporary_order bigint;
begin
  if v_user_id is null then
    raise exception using message = 'Authentication required', errcode = '42501';
  end if;

  select profile.role
  into v_role
  from public.profiles as profile
  where profile.id = v_user_id;

  if v_role is distinct from 'opd_desk'::public.user_role then
    raise exception using message = 'OPD desk role required', errcode = '42501';
  end if;

  if p_entry_id is null
    or p_direction is null
    or p_direction not in ('up', 'down')
  then
    raise exception using message = 'A queue entry and direction are required', errcode = '22023';
  end if;

  select entry.*
  into v_entry
  from public.opd_queue_entries as entry
  where entry.id = p_entry_id
    and entry.queue_date = (timezone('Asia/Kolkata', clock_timestamp()))::date
    and entry.status = 'waiting';

  if not found then
    raise exception using message = 'Only waiting entries from today can be reordered', errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended(
      'campuscare:opd-queue:' || v_entry.officer_id::text || ':' || v_entry.queue_date::text,
      0
    )
  );

  select entry.*
  into v_entry
  from public.opd_queue_entries as entry
  where entry.id = p_entry_id
    and entry.queue_date = (timezone('Asia/Kolkata', clock_timestamp()))::date
    and entry.status = 'waiting'
  for update;

  if not found then
    raise exception using message = 'Only waiting entries from today can be reordered', errcode = '42501';
  end if;

  if p_direction = 'up' then
    select entry.*
    into v_neighbor
    from public.opd_queue_entries as entry
    where entry.officer_id = v_entry.officer_id
      and entry.queue_date = v_entry.queue_date
      and entry.status = 'waiting'
      and entry.queue_order < v_entry.queue_order
    order by entry.queue_order desc
    limit 1
    for update;
  else
    select entry.*
    into v_neighbor
    from public.opd_queue_entries as entry
    where entry.officer_id = v_entry.officer_id
      and entry.queue_date = v_entry.queue_date
      and entry.status = 'waiting'
      and entry.queue_order > v_entry.queue_order
    order by entry.queue_order
    limit 1
    for update;
  end if;

  if not found then
    raise exception using message = 'There is no adjacent waiting entry in that direction', errcode = 'P0001';
  end if;

  select coalesce(max(entry.queue_order), 0) + 1
  into v_temporary_order
  from public.opd_queue_entries as entry
  where entry.officer_id = v_entry.officer_id
    and entry.queue_date = v_entry.queue_date;

  update public.opd_queue_entries
  set queue_order = v_temporary_order
  where id = v_entry.id;

  update public.opd_queue_entries
  set queue_order = v_entry.queue_order
  where id = v_neighbor.id;

  update public.opd_queue_entries
  set queue_order = v_neighbor.queue_order
  where id = v_entry.id;
end;
$$;

revoke all on function public.reorder_opd_queue_entry(uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function public.reorder_opd_queue_entry(uuid, text)
  to authenticated;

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
    raise exception using message = 'Authentication required', errcode = '42501';
  end if;

  if not exists (
    select 1
    from public.profiles as profile
    where profile.id = v_patient_id
      and profile.role = 'patient'
  ) then
    raise exception using message = 'Patient role required', errcode = '42501';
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
    order by queue_entry.queue_order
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
          and ahead.queue_order <= active.queue_order
      )
      else 0
    end,
    case
      when active.status = 'waiting' and history.average_service_minutes is not null
        then round(
          greatest(
            (
              select count(*)::numeric - 1
              from public.opd_queue_entries as ahead
              where ahead.officer_id = active.officer_id
                and ahead.queue_date = active.queue_date
                and ahead.status = 'waiting'
                and ahead.queue_order < active.queue_order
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
    select queued.id, queued.patient_id
    from (
      select
        entry.id,
        entry.patient_id,
        row_number() over (order by entry.queue_order, entry.id) as queue_position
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

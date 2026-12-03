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

    if new.reason_category is null or new.reason_category not in (
      'General consultation',
      'Follow-up',
      'Certificate or fitness',
      'Counselling',
      'Other',
      'Dental services',
      'Physiotherapy',
      'Campus wellness',
      'Other campus health service'
    ) then
      raise exception 'Unsupported reason category';
    end if;

    new.note := nullif(btrim(new.note), '');
    if new.note is not null and length(new.note) > 200 then
      raise exception 'Note must be 200 characters or fewer';
    end if;
    if new.note ~* '\m(diagnos|prescri|medicat|treat|symptom|illness|disease|condition|dosage)\w*\M' then
      raise exception 'Appointment notes must be non-clinical coordination only';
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

create or replace function public.book_appointment(
  p_slot_id uuid,
  p_reason_category text,
  p_note text default null
)
returns public.appointments
language plpgsql
security definer
set search_path = public
as $$
declare
  v_patient_id uuid;
  v_role public.user_role;
  v_slot public.availability_slots%rowtype;
  v_appointment public.appointments%rowtype;
  v_note text;
begin
  v_patient_id := auth.uid();
  if v_patient_id is null then
    raise exception 'Authentication required';
  end if;

  select profile.role
  into v_role
  from public.profiles as profile
  where profile.id = v_patient_id;

  if not found then
    raise exception 'Profile not found';
  end if;

  if v_role is distinct from 'patient'::public.user_role then
    raise exception 'Patient role required';
  end if;

  if p_slot_id is null then
    raise exception 'Slot is required';
  end if;

  if p_reason_category is null or p_reason_category not in (
    'General consultation',
    'Follow-up',
    'Certificate or fitness',
    'Counselling',
    'Other',
    'Dental services',
    'Physiotherapy',
    'Campus wellness',
    'Other campus health service'
  ) then
    raise exception 'Unsupported reason category';
  end if;

  v_note := nullif(btrim(p_note), '');
  if v_note is not null and length(v_note) > 200 then
    raise exception 'Note must be 200 characters or fewer';
  end if;
  if v_note ~* '\m(diagnos|prescri|medicat|treat|symptom|illness|disease|condition|dosage)\w*\M' then
    raise exception 'Appointment notes must be non-clinical coordination only';
  end if;

  select *
  into v_slot
  from public.availability_slots
  where id = p_slot_id
  for update;

  if not found then
    raise exception 'Slot not found';
  end if;

  if v_slot.is_booked then
    raise exception 'Slot is already booked';
  end if;

  if v_slot.slot_start <= clock_timestamp() then
    raise exception 'Slot is in the past';
  end if;

  update public.availability_slots
  set is_booked = true
  where id = v_slot.id;

  insert into public.appointments (
    patient_id,
    officer_id,
    slot_id,
    reason_category,
    note,
    status
  )
  values (
    v_patient_id,
    v_slot.officer_id,
    v_slot.id,
    btrim(p_reason_category),
    v_note,
    'booked'
  )
  returning * into v_appointment;

  return v_appointment;
end;
$$;

create or replace function public.appointment_change_cutoff_hours()
returns integer
language plpgsql
stable
set search_path = pg_catalog
as $$
declare
  v_configured_hours text := current_setting(
    'campuscare.appointment_change_cutoff_hours',
    true
  );
begin
  if v_configured_hours ~ '^[0-9]{1,2}$'
    and v_configured_hours::integer between 1 and 24
  then
    return v_configured_hours::integer;
  end if;

  return 2;
end;
$$;

revoke all on function public.appointment_change_cutoff_hours()
  from public, anon, authenticated, service_role;
grant execute on function public.appointment_change_cutoff_hours()
  to authenticated;

create or replace function public.guard_patient_appointment_update()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_slot_start timestamptz;
begin
  if public.current_role() = 'patient'
    and current_user not in ('postgres', 'service_role')
  then
    if new.status <> 'cancelled'
      or to_jsonb(new) - 'status' is distinct from to_jsonb(old) - 'status'
    then
      raise exception 'Patients may only cancel their own appointments';
    end if;

    select slot.slot_start
    into v_slot_start
    from public.availability_slots as slot
    where slot.id = old.slot_id
    for update;

    if not found or v_slot_start <= clock_timestamp()
      + make_interval(hours => public.appointment_change_cutoff_hours())
    then
      raise exception using message = 'Appointments cannot be changed within the cutoff window', errcode = 'P0001';
    end if;
  end if;

  return new;
end;
$$;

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
  v_current_slot_start timestamptz;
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

  select appointment.*
  into v_appointment
  from public.appointments as appointment
  where appointment.id = p_appointment_id
    and appointment.patient_id = v_patient_id
  for update of appointment;

  select slot.slot_start
  into v_current_slot_start
  from public.availability_slots as slot
  where slot.id = v_appointment.slot_id
  for update;

  if not found or v_appointment.status <> 'booked' then
    raise exception using message = 'Appointment cannot be rescheduled', errcode = '42501';
  end if;

  if v_current_slot_start <= clock_timestamp()
    + make_interval(hours => public.appointment_change_cutoff_hours())
  then
    raise exception using message = 'Appointments cannot be changed within the cutoff window', errcode = 'P0001';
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

create or replace function public.cancel_patient_appointment(
  p_appointment_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_patient_id uuid := auth.uid();
  v_appointment public.appointments%rowtype;
  v_slot_start timestamptz;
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

  if p_appointment_id is null then
    raise exception using message = 'Appointment is required', errcode = '22023';
  end if;

  select appointment.*
  into v_appointment
  from public.appointments as appointment
  where appointment.id = p_appointment_id
    and appointment.patient_id = v_patient_id
  for update of appointment;

  select slot.slot_start
  into v_slot_start
  from public.availability_slots as slot
  where slot.id = v_appointment.slot_id
  for update;

  if not found or v_appointment.status not in ('booked', 'checked_in') then
    raise exception using message = 'Appointment cannot be cancelled', errcode = '42501';
  end if;

  if v_slot_start <= clock_timestamp()
    + make_interval(hours => public.appointment_change_cutoff_hours())
  then
    raise exception using message = 'Appointments cannot be changed within the cutoff window', errcode = 'P0001';
  end if;

  update public.appointments
  set status = 'cancelled'
  where id = v_appointment.id;

  return v_appointment.id;
end;
$$;

revoke all on function public.reschedule_patient_appointment(uuid, uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.reschedule_patient_appointment(uuid, uuid)
  to authenticated;

revoke all on function public.cancel_patient_appointment(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.cancel_patient_appointment(uuid)
  to authenticated;

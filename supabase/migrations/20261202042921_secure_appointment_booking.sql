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

  if v_note is not null and v_note not in (
    'Accessibility arrangement',
    'Preferred contact time',
    'Campus logistics',
    'Other coordination request'
  ) then
    raise exception 'Unsupported coordination note';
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

  -- Check wall-clock time after the row lock; now() is fixed at transaction start.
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

revoke all on function public.book_appointment(uuid, text, text)
  from public, anon, authenticated, service_role;
grant execute on function public.book_appointment(uuid, text, text)
  to authenticated;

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
      'Dental services',
      'Physiotherapy',
      'Campus wellness',
      'Other campus health service'
    ) then
      raise exception 'Unsupported reason category';
    end if;

    new.note := nullif(btrim(new.note), '');
    if new.note is not null and new.note not in (
      'Accessibility arrangement',
      'Preferred contact time',
      'Campus logistics',
      'Other coordination request'
    ) then
      raise exception 'Unsupported coordination note';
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

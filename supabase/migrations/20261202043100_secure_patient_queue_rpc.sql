create or replace function public.get_patient_queue_entries()
returns table (
  entry_id uuid,
  appointment_id uuid,
  token_number integer,
  status public.queue_status,
  queue_date date,
  checked_in_at timestamptz,
  called_at timestamptz,
  completed_at timestamptz,
  department text,
  room_location text,
  officer_display_name text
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
  select
    queue_entry.id,
    queue_entry.appointment_id,
    queue_entry.token_number,
    queue_entry.status,
    queue_entry.queue_date,
    queue_entry.checked_in_at,
    queue_entry.called_at,
    queue_entry.completed_at,
    department.name,
    officer.room_label,
    officer_profile.full_name
  from public.opd_queue_entries as queue_entry
  join public.officer_profiles as officer
    on officer.id = queue_entry.officer_id
  join public.departments as department
    on department.id = officer.department_id
  join public.profiles as officer_profile
    on officer_profile.id = officer.profile_id
  where queue_entry.patient_id = v_patient_id
  order by queue_entry.queue_date desc, queue_entry.token_number asc;
end;
$$;

revoke all on function public.get_patient_queue_entries() from public, anon, authenticated, service_role;
grant execute on function public.get_patient_queue_entries() to authenticated;

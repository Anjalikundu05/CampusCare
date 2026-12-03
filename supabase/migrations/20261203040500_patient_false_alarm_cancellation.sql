create or replace function public.cancel_patient_incident(p_incident_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_patient_id uuid := auth.uid();
  v_role public.user_role;
  v_incident public.incidents%rowtype;
begin
  if v_patient_id is null then
    raise exception using message = 'Authentication required', errcode = '42501';
  end if;

  select profile.role
  into v_role
  from public.profiles as profile
  where profile.id = v_patient_id;

  if v_role is distinct from 'patient'::public.user_role then
    raise exception using message = 'Patient role required', errcode = '42501';
  end if;

  select incident.*
  into v_incident
  from public.incidents as incident
  where incident.id = p_incident_id
    and incident.reporter_id = v_patient_id
  for update;

  if not found then
    raise exception using message = 'Incident is unavailable to this patient', errcode = '42501';
  end if;

  if v_incident.status not in ('reported', 'escalated') then
    raise exception using message = 'Incident is no longer eligible for cancellation', errcode = 'P0001';
  end if;

  update public.incidents
  set
    status = 'cancelled',
    resolution_category = 'false_alarm',
    resolution_note = null
  where id = v_incident.id;
end;
$$;

revoke all on function public.cancel_patient_incident(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.cancel_patient_incident(uuid)
  to authenticated;

create or replace function public.update_responder_incident_status(
  p_incident_id uuid,
  p_target_status text,
  p_resolution_category text default null,
  p_resolution_note text default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_responder_id uuid := auth.uid();
  v_role public.user_role;
  v_incident public.incidents%rowtype;
  v_note text := nullif(btrim(p_resolution_note), '');
begin
  if v_responder_id is null then
    raise exception using message = 'Authentication required', errcode = '42501';
  end if;

  select profile.role
  into v_role
  from public.profiles as profile
  where profile.id = v_responder_id;

  if v_role is distinct from 'responder'::public.user_role then
    raise exception using message = 'Responder role required', errcode = '42501';
  end if;

  if p_incident_id is null or p_target_status is null then
    raise exception using message = 'Incident and target status are required', errcode = '22023';
  end if;

  if p_target_status not in ('acknowledged', 'en_route', 'on_scene', 'resolved') then
    raise exception using message = 'Unsupported incident action', errcode = '22023';
  end if;

  if v_note is not null and length(v_note) > 200 then
    raise exception using message = 'Resolution note must be 200 characters or fewer', errcode = '22023';
  end if;

  select incident.*
  into v_incident
  from public.incidents as incident
  where incident.id = p_incident_id
  for update;

  if not found or v_incident.assigned_to is distinct from v_responder_id then
    raise exception using message = 'Incident is unavailable to this responder', errcode = '42501';
  end if;

  if not (
    (
      p_target_status = 'acknowledged'
      and v_incident.status in ('reported', 'escalated')
    )
    or (p_target_status = 'en_route' and v_incident.status = 'acknowledged')
    or (p_target_status = 'on_scene' and v_incident.status = 'en_route')
    or (p_target_status = 'resolved' and v_incident.status = 'on_scene')
  ) then
    raise exception using message = 'Incident status changed or action is not allowed', errcode = 'P0001';
  end if;

  if p_target_status = 'resolved' then
    if p_resolution_category is null
      or p_resolution_category not in (
        'handled_on_site',
        'referred_to_opd',
        'referred_to_hospital',
        'false_alarm'
      )
    then
      raise exception using message = 'A valid resolution category is required', errcode = '22023';
    end if;
  elsif p_resolution_category is not null or v_note is not null then
    raise exception using message = 'Resolution details are only accepted when resolving an incident', errcode = '22023';
  end if;

  update public.incidents
  set
    status = p_target_status::public.incident_status,
    resolution_category = case
      when p_target_status = 'resolved' then p_resolution_category
      else resolution_category
    end,
    resolution_note = case
      when p_target_status = 'resolved' then v_note
      else resolution_note
    end
  where id = p_incident_id;
end;
$$;

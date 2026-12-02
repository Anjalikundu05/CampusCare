alter table public.incidents
  add column submission_key uuid;

create unique index incidents_reporter_submission_key_unique_idx
  on public.incidents (reporter_id, submission_key)
  where submission_key is not null;

revoke insert on public.incidents from public, anon, authenticated;
drop policy if exists incidents_patient_create_own on public.incidents;

create or replace function public.report_patient_incident(
  p_type text,
  p_location_id uuid,
  p_location_note text,
  p_short_note text,
  p_latitude double precision,
  p_longitude double precision,
  p_submission_key uuid
)
returns table (
  incident_id uuid,
  reported_at timestamptz,
  assigned_to uuid,
  escalation_level integer
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_patient_id uuid := auth.uid();
  v_role public.user_role;
  v_reported_at timestamptz;
  v_location_note text := nullif(btrim(p_location_note), '');
  v_short_note text := nullif(btrim(p_short_note), '');
  v_assignee uuid;
  v_escalation_level integer := 0;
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

  if p_type is null or p_type not in ('medical', 'injury', 'fire_related', 'other') then
    raise exception using message = 'Unsupported incident type', errcode = '22023';
  end if;

  if p_location_id is null then
    raise exception using message = 'Location is required', errcode = '22023';
  end if;

  if not exists (
    select 1
    from public.campus_locations as location
    where location.id = p_location_id
  ) then
    raise exception using message = 'Location not found', errcode = '22023';
  end if;

  if v_location_note is not null and length(v_location_note) > 200 then
    raise exception using message = 'Location note must be 200 characters or fewer', errcode = '22023';
  end if;

  if v_short_note is not null and length(v_short_note) > 200 then
    raise exception using message = 'Incident note must be 200 characters or fewer', errcode = '22023';
  end if;

  if (p_latitude is null) <> (p_longitude is null) then
    raise exception using message = 'GPS coordinates must include both latitude and longitude', errcode = '22023';
  end if;

  if p_latitude is not null and (
    p_latitude < -90 or p_latitude > 90
    or p_longitude < -180 or p_longitude > 180
  ) then
    raise exception using message = 'GPS coordinates are outside the valid range', errcode = '22023';
  end if;

  if p_submission_key is null then
    raise exception using message = 'Submission key is required', errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_patient_id::text, 0));

  select incident.*
  into v_incident
  from public.incidents as incident
  where incident.reporter_id = v_patient_id
    and incident.submission_key = p_submission_key;

  if found then
    return query
    select
      v_incident.id,
      v_incident.reported_at,
      v_incident.assigned_to,
      v_incident.escalation_level;
    return;
  end if;

  if (
    select count(*)
    from public.incidents as incident
    where incident.reporter_id = v_patient_id
      and incident.status not in ('resolved', 'cancelled')
  ) >= 3 then
    raise exception using message = 'Open incident limit reached', errcode = 'P0001';
  end if;

  v_reported_at := clock_timestamp();

  select duty.responder_id
  into v_assignee
  from public.responder_duty as duty
  join public.profiles as responder
    on responder.id = duty.responder_id
   and responder.role = 'responder'
  where duty.shift_start <= v_reported_at
    and duty.shift_end > v_reported_at
  order by duty.priority_order, duty.shift_start, duty.id
  limit 1;

  if v_assignee is null then
    select profile.id
    into v_assignee
    from public.profiles as profile
    where profile.role = 'admin'
    order by profile.created_at, profile.id
    limit 1;

    if v_assignee is null then
      raise exception using message = 'No authorized admin fallback is available', errcode = 'P0001';
    end if;

    v_escalation_level := 1;
  end if;

  insert into public.incidents (
    reporter_id,
    type,
    location_id,
    location_note,
    latitude,
    longitude,
    short_note,
    status,
    assigned_to,
    reported_at,
    escalation_level,
    submission_key
  )
  values (
    v_patient_id,
    p_type::public.incident_type,
    p_location_id,
    v_location_note,
    p_latitude,
    p_longitude,
    v_short_note,
    'reported',
    v_assignee,
    v_reported_at,
    v_escalation_level,
    p_submission_key
  )
  returning * into v_incident;

  insert into public.notifications (user_id, type, title, body, link)
  values (
    v_assignee,
    'incident_reported',
    'New campus incident assigned',
    'A campus incident report needs your acknowledgement.',
    case when v_escalation_level = 1 then '/admin' else '/responder' end
  );

  return query
  select
    v_incident.id,
    v_incident.reported_at,
    v_incident.assigned_to,
    v_incident.escalation_level;
end;
$$;

revoke all on function public.report_patient_incident(
  text, uuid, text, text, double precision, double precision, uuid
) from public, anon, authenticated, service_role;
grant execute on function public.report_patient_incident(
  text, uuid, text, text, double precision, double precision, uuid
) to authenticated;

create or replace function public.get_patient_incident_summary(p_incident_id uuid)
returns table (
  incident_id uuid,
  incident_type public.incident_type,
  status public.incident_status,
  location_name text,
  location_zone text,
  location_note text,
  short_note text,
  has_gps boolean,
  assigned_first_name text,
  reported_at timestamptz,
  acknowledged_at timestamptz,
  arrived_at timestamptz,
  resolved_at timestamptz,
  escalation_level integer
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
  select
    incident.id,
    incident.type,
    incident.status,
    location.name,
    location.zone,
    incident.location_note,
    incident.short_note,
    incident.latitude is not null,
    case
      when assigned_profile.role = 'responder'
        then nullif(split_part(btrim(assigned_profile.full_name), ' ', 1), '')
      else null
    end,
    incident.reported_at,
    incident.acknowledged_at,
    incident.arrived_at,
    incident.resolved_at,
    incident.escalation_level
  from public.incidents as incident
  join public.campus_locations as location
    on location.id = incident.location_id
  left join public.profiles as assigned_profile
    on assigned_profile.id = incident.assigned_to
  where incident.id = p_incident_id
    and incident.reporter_id = v_patient_id;
end;
$$;

revoke all on function public.get_patient_incident_summary(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.get_patient_incident_summary(uuid)
  to authenticated;

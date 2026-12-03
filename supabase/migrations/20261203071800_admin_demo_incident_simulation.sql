alter table public.incidents
  add column is_simulated boolean not null default false;

create unique index incidents_simulated_submission_key_unique_idx
  on public.incidents (submission_key)
  where is_simulated and submission_key is not null;

create or replace function public.create_incident_for_reporter(
  p_reporter_id uuid,
  p_is_simulated boolean,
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
  v_actor_id uuid := auth.uid();
  v_actor_role public.user_role;
  v_reporter_role public.user_role;
  v_reported_at timestamptz;
  v_location_note text := nullif(btrim(p_location_note), '');
  v_short_note text := nullif(btrim(p_short_note), '');
  v_assignee uuid;
  v_escalation_level integer := 0;
  v_incident public.incidents%rowtype;
begin
  if v_actor_id is null or p_reporter_id is null or p_is_simulated is null then
    raise exception using message = 'Authentication required', errcode = '42501';
  end if;

  select profile.role
  into v_actor_role
  from public.profiles as profile
  where profile.id = v_actor_id;

  select profile.role
  into v_reporter_role
  from public.profiles as profile
  where profile.id = p_reporter_id;

  if p_is_simulated then
    if v_actor_role is distinct from 'admin'::public.user_role
      or v_reporter_role is distinct from 'patient'::public.user_role
      or not exists (
        select 1
        from public.profiles as profile
        where profile.id = p_reporter_id
          and profile.active
          and profile.email ~ '^patient[0-9]{2}@campuscare[.]test$'
      )
    then
      raise exception using message = 'Administrator role required', errcode = '42501';
    end if;
  elsif v_actor_role is distinct from 'patient'::public.user_role
    or p_reporter_id is distinct from v_actor_id
    or v_reporter_role is distinct from 'patient'::public.user_role
  then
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

  perform pg_advisory_xact_lock(
    hashtextextended('campuscare:responder-assignment', 0)
  );
  perform pg_advisory_xact_lock(hashtextextended(p_reporter_id::text, 0));

  select incident.*
  into v_incident
  from public.incidents as incident
  where incident.reporter_id = p_reporter_id
    and incident.submission_key = p_submission_key;

  if found then
    if v_incident.is_simulated is distinct from p_is_simulated then
      raise exception using message = 'Submission key conflicts with an existing report', errcode = '23505';
    end if;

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
    where incident.reporter_id = p_reporter_id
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
      and profile.active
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
    submission_key,
    is_simulated
  )
  values (
    p_reporter_id,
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
    p_submission_key,
    p_is_simulated
  )
  returning * into v_incident;

  if p_is_simulated then
    insert into public.incident_events (
      incident_id,
      actor_id,
      event_type,
      from_status,
      to_status,
      meta
    )
    values (
      v_incident.id,
      v_actor_id,
      'simulation_created',
      null,
      'reported',
      jsonb_build_object(
        'source', 'demo_page',
        'new_assignee_id', v_assignee
      )
    );
  end if;

  insert into public.notifications (user_id, type, title, body, link)
  values (
    v_assignee,
    'incident_reported',
    case
      when p_is_simulated then 'Simulated campus incident assigned'
      else 'New campus incident assigned'
    end,
    case
      when p_is_simulated then 'A simulated campus incident needs acknowledgement.'
      else 'A campus incident report needs your acknowledgement.'
    end,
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

revoke all on function public.create_incident_for_reporter(
  uuid, boolean, text, uuid, text, text, double precision, double precision, uuid
) from public, anon, authenticated, service_role;

create or replace function public.report_patient_incident_unlocked(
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
begin
  return query
  select *
  from public.create_incident_for_reporter(
    auth.uid(),
    false,
    p_type,
    p_location_id,
    p_location_note,
    p_short_note,
    p_latitude,
    p_longitude,
    p_submission_key
  );
end;
$$;

revoke all on function public.report_patient_incident_unlocked(
  text, uuid, text, text, double precision, double precision, uuid
) from public, anon, authenticated, service_role;

create or replace function public.simulate_admin_incident(p_submission_key uuid)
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
  v_admin_id uuid := auth.uid();
  v_reporter_id uuid;
  v_location public.campus_locations%rowtype;
  v_existing public.incidents%rowtype;
begin
  if v_admin_id is null or not exists (
    select 1
    from public.profiles as profile
    where profile.id = v_admin_id
      and profile.role = 'admin'
      and profile.active
  ) then
    raise exception using message = 'Administrator role required', errcode = '42501';
  end if;

  if p_submission_key is null then
    raise exception using message = 'Submission key is required', errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended('campuscare:demo-incident:' || p_submission_key::text, 0)
  );

  select incident.*
  into v_existing
  from public.incidents as incident
  where incident.is_simulated
    and incident.submission_key = p_submission_key;

  if found then
    return query
    select
      v_existing.id,
      v_existing.reported_at,
      v_existing.assigned_to,
      v_existing.escalation_level;
    return;
  end if;

  select profile.id
  into v_reporter_id
  from public.profiles as profile
  where profile.role = 'patient'
    and profile.active
    and profile.email ~ '^patient[0-9]{2}@campuscare[.]test$'
    and (
      select count(*)
      from public.incidents as incident
      where incident.reporter_id = profile.id
        and incident.status not in ('resolved', 'cancelled')
    ) < 3
  order by (
    select count(*)
    from public.incidents as incident
    where incident.reporter_id = profile.id
      and incident.status not in ('resolved', 'cancelled')
  ), profile.email
  limit 1;

  if v_reporter_id is null then
    raise exception using message = 'No seeded patient account is available for the simulation', errcode = 'P0001';
  end if;

  select location.*
  into v_location
  from public.campus_locations as location
  where location.name = 'Sports Complex'
  limit 1;

  if not found then
    raise exception using message = 'The demo campus location is unavailable', errcode = 'P0001';
  end if;

  return query
  select *
  from public.create_incident_for_reporter(
    v_reporter_id,
    true,
    'injury',
    v_location.id,
    'Near the east entrance to the Sports Complex.',
    'Simulation only: a campus member is waiting with a companion.',
    v_location.latitude,
    v_location.longitude,
    p_submission_key
  );
end;
$$;

revoke all on function public.simulate_admin_incident(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.simulate_admin_incident(uuid)
  to authenticated;

create or replace function public.route_incident_notification_link()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_incident_id uuid;
begin
  if new.type = 'incident_reported' then
    select event.incident_id
    into v_incident_id
    from public.incident_events as event
    where event.event_type in ('assignment_changed', 'simulation_created')
      and event.meta ->> 'new_assignee_id' = new.user_id::text
      and event.created_at >= transaction_timestamp()
    order by event.created_at desc, event.id desc
    limit 1;

    if v_incident_id is null then
      select incident.id
      into v_incident_id
      from public.incidents as incident
      where incident.assigned_to = new.user_id
        and incident.status in ('reported', 'escalated')
      order by incident.reported_at desc, incident.id desc
      limit 1;
    end if;
  elsif new.type = 'incident_escalated' then
    select event.incident_id
    into v_incident_id
    from public.incident_events as event
    where event.event_type = 'escalated'
    order by event.created_at desc, event.id desc
    limit 1;
  end if;

  if v_incident_id is not null then
    new.link := '/emergency/' || v_incident_id::text;
  end if;

  return new;
end;
$$;

revoke all on function public.route_incident_notification_link()
  from public, anon, authenticated;

drop function public.get_patient_incident_summary(uuid);

create function public.get_patient_incident_summary(p_incident_id uuid)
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
  escalation_level integer,
  is_simulated boolean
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
    incident.escalation_level,
    incident.is_simulated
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

drop function public.get_responder_incidents(boolean, uuid);

create function public.get_responder_incidents(
  p_history boolean default false,
  p_incident_id uuid default null
)
returns table (
  incident_id uuid,
  type public.incident_type,
  status public.incident_status,
  location_name text,
  location_zone text,
  location_note text,
  short_note text,
  reporter_name text,
  reporter_phone text,
  assigned_to uuid,
  assigned_name text,
  reported_at timestamptz,
  acknowledged_at timestamptz,
  arrived_at timestamptz,
  resolved_at timestamptz,
  escalation_level integer,
  ack_timeout_seconds integer,
  resolution_category text,
  resolution_note text,
  is_simulated boolean
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_responder_id uuid := auth.uid();
begin
  if v_responder_id is null then
    raise exception using message = 'Authentication required', errcode = '42501';
  end if;

  if not exists (
    select 1
    from public.profiles as profile
    where profile.id = v_responder_id
      and profile.role = 'responder'
  ) then
    raise exception using message = 'Responder role required', errcode = '42501';
  end if;

  if p_history is null then
    raise exception using message = 'History filter is required', errcode = '22023';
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
    case when incident.is_simulated then null else reporter.full_name end,
    case when incident.is_simulated then null else reporter.phone end,
    incident.assigned_to,
    assignee.full_name,
    incident.reported_at,
    incident.acknowledged_at,
    incident.arrived_at,
    incident.resolved_at,
    incident.escalation_level,
    (
      select rule.ack_timeout_seconds
      from public.escalation_rules as rule
      where rule.level = 1
        and (rule.incident_type = incident.type or rule.incident_type is null)
      order by (rule.incident_type is null), rule.id
      limit 1
    ),
    incident.resolution_category,
    incident.resolution_note,
    incident.is_simulated
  from public.incidents as incident
  join public.campus_locations as location
    on location.id = incident.location_id
  join public.profiles as reporter
    on reporter.id = incident.reporter_id
  left join public.profiles as assignee
    on assignee.id = incident.assigned_to
  where incident.assigned_to = v_responder_id
    and (
      (p_incident_id is not null and incident.id = p_incident_id)
      or (
        p_incident_id is null
        and p_history
        and incident.status = 'resolved'
      )
      or (
        p_incident_id is null
        and not p_history
        and incident.status not in ('resolved', 'cancelled')
      )
    )
  order by incident.reported_at desc, incident.id;
end;
$$;

revoke all on function public.get_responder_incidents(boolean, uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.get_responder_incidents(boolean, uuid)
  to authenticated;

alter table public.incidents
  add column resolution_category text,
  add column resolution_note text;

alter table public.incidents
  add constraint incidents_resolution_category_valid
  check (
    resolution_category is null
    or resolution_category in (
      'handled_on_site',
      'referred_to_opd',
      'referred_to_hospital',
      'false_alarm'
    )
  ),
  add constraint incidents_resolution_note_max_length
  check (resolution_note is null or length(resolution_note) <= 200);

create or replace function public.handle_incident_status_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if old.status is distinct from new.status then
    if new.status = 'acknowledged' and new.acknowledged_at is null then
      new.acknowledged_at := clock_timestamp();
    end if;

    if new.status = 'on_scene' and new.arrived_at is null then
      new.arrived_at := clock_timestamp();
    end if;

    if new.status = 'resolved' and new.resolved_at is null then
      new.resolved_at := clock_timestamp();
    end if;

    insert into public.incident_events (
      incident_id,
      actor_id,
      event_type,
      from_status,
      to_status,
      meta
    )
    values (
      new.id,
      auth.uid(),
      'status_changed',
      old.status,
      new.status,
      jsonb_build_object(
        'acknowledged_at', new.acknowledged_at,
        'arrived_at', new.arrived_at,
        'resolved_at', new.resolved_at,
        'resolution_category', new.resolution_category,
        'resolution_note', new.resolution_note
      )
    );
  end if;

  return new;
end;
$$;

create or replace function public.guard_incident_update()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if public.current_role() = 'responder'
    and current_user not in ('postgres', 'service_role')
  then
    if to_jsonb(new) - 'status' is distinct from to_jsonb(old) - 'status' then
      raise exception 'Responders may only update incident status';
    end if;

    if not (
      (old.status in ('reported', 'escalated') and new.status = 'acknowledged')
      or (old.status = 'acknowledged' and new.status = 'en_route')
      or (old.status = 'en_route' and new.status = 'on_scene')
    ) then
      raise exception 'Incident status transition is not allowed';
    end if;
  end if;

  return new;
end;
$$;

alter function public.report_patient_incident(
  text, uuid, text, text, double precision, double precision, uuid
) rename to report_patient_incident_unlocked;

revoke all on function public.report_patient_incident_unlocked(
  text, uuid, text, text, double precision, double precision, uuid
) from public, anon, authenticated, service_role;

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
begin
  perform pg_advisory_xact_lock(
    hashtextextended('campuscare:responder-assignment', 0)
  );

  return query
  select *
  from public.report_patient_incident_unlocked(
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

revoke all on function public.report_patient_incident(
  text, uuid, text, text, double precision, double precision, uuid
) from public, anon, authenticated, service_role;
grant execute on function public.report_patient_incident(
  text, uuid, text, text, double precision, double precision, uuid
) to authenticated;

create or replace function public.get_responder_incidents(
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
  resolution_note text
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
    reporter.full_name,
    reporter.phone,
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
    incident.resolution_note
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

create or replace function public.get_responder_duty_status()
returns table (
  is_on_duty boolean,
  shift_end_at timestamptz,
  server_now timestamptz
)
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_responder_id uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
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

  return query
  select
    exists (
      select 1
      from public.responder_duty as duty
      where duty.responder_id = v_responder_id
        and duty.shift_start <= v_now
        and duty.shift_end > v_now
    ),
    (
      select duty.shift_end
      from public.responder_duty as duty
      where duty.responder_id = v_responder_id
        and duty.shift_start <= v_now
        and duty.shift_end > v_now
      order by duty.shift_end
      limit 1
    ),
    v_now;
end;
$$;

revoke all on function public.get_responder_duty_status()
  from public, anon, authenticated, service_role;
grant execute on function public.get_responder_duty_status()
  to authenticated;

create or replace function public.set_responder_duty(
  p_on_duty boolean,
  p_shift_end_at timestamptz default null
)
returns table (
  is_on_duty boolean,
  shift_end_at timestamptz,
  reassigned_count integer
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_responder_id uuid := auth.uid();
  v_role public.user_role;
  v_now timestamptz;
  v_priority integer;
  v_incident record;
  v_new_assignee uuid;
  v_is_admin_fallback boolean;
  v_reassigned_count integer := 0;
begin
  if v_responder_id is null then
    raise exception using message = 'Authentication required', errcode = '42501';
  end if;

  select profile.role
  into v_role
  from public.profiles as profile
  where profile.id = v_responder_id
  for update;

  if v_role is distinct from 'responder'::public.user_role then
    raise exception using message = 'Responder role required', errcode = '42501';
  end if;

  if p_on_duty is null then
    raise exception using message = 'Duty state is required', errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended('campuscare:responder-assignment', 0)
  );
  v_now := clock_timestamp();

  if p_on_duty then
    if p_shift_end_at is null or p_shift_end_at <= v_now then
      raise exception using message = 'A future shift end time is required', errcode = '22023';
    end if;

    if exists (
      select 1
      from public.responder_duty as duty
      where duty.responder_id = v_responder_id
        and duty.shift_start <= v_now
        and duty.shift_end > v_now
    ) then
      raise exception using message = 'Responder is already on duty', errcode = 'P0001';
    end if;

    select coalesce(max(duty.priority_order), 0) + 1
    into v_priority
    from public.responder_duty as duty
    join public.profiles as profile
      on profile.id = duty.responder_id
     and profile.role = 'responder'
    where duty.responder_id <> v_responder_id
      and duty.shift_start <= v_now
      and duty.shift_end > v_now;

    insert into public.responder_duty (
      responder_id,
      shift_start,
      shift_end,
      priority_order
    )
    values (
      v_responder_id,
      v_now,
      p_shift_end_at,
      v_priority
    );

    return query select true, p_shift_end_at, 0;
    return;
  end if;

  if p_shift_end_at is not null then
    raise exception using message = 'Shift end is only accepted when starting duty', errcode = '22023';
  end if;

  update public.responder_duty as duty
  set shift_end = v_now
  where duty.responder_id = v_responder_id
    and duty.shift_start <= v_now
    and duty.shift_end > v_now;

  for v_incident in
    select incident.id, incident.status, incident.escalation_level
    from public.incidents as incident
    where incident.assigned_to = v_responder_id
      and incident.status in ('reported', 'escalated')
    order by incident.reported_at, incident.id
    for update
  loop
    select duty.responder_id
    into v_new_assignee
    from public.responder_duty as duty
    join public.profiles as responder
      on responder.id = duty.responder_id
     and responder.role = 'responder'
    where duty.responder_id <> v_responder_id
      and duty.shift_start <= v_now
      and duty.shift_end > v_now
    order by duty.priority_order, duty.shift_start, duty.id
    limit 1;

    v_is_admin_fallback := false;

    if v_new_assignee is null then
      select profile.id
      into v_new_assignee
      from public.profiles as profile
      where profile.role = 'admin'
      order by profile.created_at, profile.id
      limit 1;

      if v_new_assignee is null then
        raise exception using message = 'No eligible responder or campus administrator is available', errcode = 'P0001';
      end if;

      v_is_admin_fallback := true;
    end if;

    update public.incidents as incident
    set
      assigned_to = v_new_assignee,
      escalation_level = case
        when v_is_admin_fallback then greatest(v_incident.escalation_level, 1)
        else v_incident.escalation_level
      end
    where incident.id = v_incident.id;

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
      v_responder_id,
      'assignment_changed',
      v_incident.status,
      v_incident.status,
      jsonb_build_object(
        'previous_assignee_id', v_responder_id,
        'new_assignee_id', v_new_assignee,
        'reason', 'responder_off_duty',
        'admin_fallback', v_is_admin_fallback
      )
    );

    insert into public.notifications (user_id, type, title, body, link)
    values (
      v_new_assignee,
      'incident_reported',
      case
        when v_is_admin_fallback then 'Campus incident needs review'
        else 'Incident reassigned to you'
      end,
      'An unacknowledged campus incident was reassigned.',
      case when v_is_admin_fallback then '/admin' else '/responder' end
    );

    v_reassigned_count := v_reassigned_count + 1;
    v_new_assignee := null;
  end loop;

  return query select false, null::timestamptz, v_reassigned_count;
end;
$$;

revoke all on function public.set_responder_duty(boolean, timestamptz)
  from public, anon, authenticated, service_role;
grant execute on function public.set_responder_duty(boolean, timestamptz)
  to authenticated;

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
    if p_resolution_category not in (
      'handled_on_site',
      'referred_to_opd',
      'referred_to_hospital',
      'false_alarm'
    ) then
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

revoke all on function public.update_responder_incident_status(
  uuid, text, text, text
) from public, anon, authenticated, service_role;
grant execute on function public.update_responder_incident_status(
  uuid, text, text, text
) to authenticated;

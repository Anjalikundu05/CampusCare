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
      where rule.level = incident.escalation_level + 1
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

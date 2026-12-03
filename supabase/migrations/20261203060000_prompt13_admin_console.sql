alter table public.profiles
  add column if not exists active boolean not null default true;

create index if not exists profiles_active_role_idx
  on public.profiles(active, role);

update public.profiles
set active = true
where active is null;

create or replace function public.log_admin_audit(
  p_action text,
  p_entity text,
  p_entity_id uuid default null,
  p_meta jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor_id uuid := auth.uid();
  v_log_id uuid;
begin
  if v_actor_id is null
    or public.current_role() is distinct from 'admin'::public.user_role
  then
    raise exception using message = 'Administrator role required', errcode = '42501';
  end if;

  if p_action is null or length(btrim(p_action)) = 0
    or p_entity is null or length(btrim(p_entity)) = 0
  then
    raise exception using message = 'Audit action and entity are required', errcode = '22023';
  end if;

  if p_meta is null or jsonb_typeof(p_meta) <> 'object' then
    raise exception using message = 'Audit metadata must be an object', errcode = '22023';
  end if;

  insert into public.audit_logs(actor_id, action, entity, entity_id, meta)
  values (v_actor_id, btrim(p_action), btrim(p_entity), p_entity_id, p_meta)
  returning id into v_log_id;

  return v_log_id;
end;
$$;

revoke all on function public.log_admin_audit(text, text, uuid, jsonb)
  from public, anon, authenticated, service_role;
grant execute on function public.log_admin_audit(text, text, uuid, jsonb)
  to authenticated;

create or replace function public.set_profile_active(
  p_profile_id uuid,
  p_active boolean
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor_id uuid := auth.uid();
  v_old_active boolean;
begin
  if v_actor_id is null
    or public.current_role() is distinct from 'admin'::public.user_role
  then
    raise exception using message = 'Administrator role required', errcode = '42501';
  end if;
  if p_profile_id is null or p_profile_id = v_actor_id then
    raise exception using message = 'Your own account cannot be deactivated', errcode = '22023';
  end if;

  select active into v_old_active
  from public.profiles
  where id = p_profile_id
  for update;

  if not found then
    raise exception using message = 'Account not found', errcode = 'P0002';
  end if;

  update public.profiles
  set active = p_active
  where id = p_profile_id;

  perform public.log_admin_audit(
    case when p_active then 'account_reactivated' else 'account_deactivated' end,
    'profile',
    p_profile_id,
    jsonb_build_object('active_before', v_old_active, 'active_after', p_active)
  );
end;
$$;

revoke all on function public.set_profile_active(uuid, boolean)
  from public, anon, authenticated, service_role;
grant execute on function public.set_profile_active(uuid, boolean) to authenticated;

create or replace function public.upsert_responder_roster(
  p_duty_id uuid,
  p_responder_id uuid,
  p_shift_start timestamptz,
  p_shift_end timestamptz,
  p_priority_order integer default 1
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_duty_id uuid;
begin
  if auth.uid() is null
    or public.current_role() is distinct from 'admin'::public.user_role
  then
    raise exception using message = 'Administrator role required', errcode = '42501';
  end if;

  if p_shift_end <= p_shift_start then
    raise exception using message = 'Shift end must be after shift start', errcode = '22023';
  end if;
  if p_priority_order is null or p_priority_order < 1 then
    raise exception using message = 'Priority order must be positive', errcode = '22023';
  end if;
  if not exists (
    select 1
    from public.profiles
    where id = p_responder_id
      and role = 'responder'
      and active
  ) then
    raise exception using message = 'Choose an active responder account', errcode = '22023';
  end if;
  if exists (
    select 1
    from public.responder_duty
    where responder_id = p_responder_id
      and (p_duty_id is null or id <> p_duty_id)
      and tstzrange(shift_start, shift_end, '[)')
          && tstzrange(p_shift_start, p_shift_end, '[)')
  ) then
    raise exception using message = 'This responder already has an overlapping shift', errcode = '23P01';
  end if;

  insert into public.responder_duty(
    id, responder_id, shift_start, shift_end, priority_order
  )
  values (
    coalesce(p_duty_id, gen_random_uuid()),
    p_responder_id,
    p_shift_start,
    p_shift_end,
    p_priority_order
  )
  on conflict (id)
  do update set
    responder_id = excluded.responder_id,
    shift_start = excluded.shift_start,
    shift_end = excluded.shift_end,
    priority_order = excluded.priority_order
  returning id into v_duty_id;

  perform public.log_admin_audit(
    case when p_duty_id is null then 'roster_shift_created' else 'roster_shift_updated' end,
    'responder_duty',
    v_duty_id,
    jsonb_build_object(
      'responder_id', p_responder_id,
      'shift_start', p_shift_start,
      'shift_end', p_shift_end,
      'priority_order', p_priority_order
    )
  );

  return v_duty_id;
end;
$$;

revoke all on function public.upsert_responder_roster(uuid, uuid, timestamptz, timestamptz, integer)
  from public, anon, authenticated, service_role;
grant execute on function public.upsert_responder_roster(uuid, uuid, timestamptz, timestamptz, integer)
  to authenticated;

create or replace function public.delete_responder_roster(p_duty_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_responder_id uuid;
  v_shift_start timestamptz;
  v_shift_end timestamptz;
begin
  if auth.uid() is null
    or public.current_role() is distinct from 'admin'::public.user_role
  then
    raise exception using message = 'Administrator role required', errcode = '42501';
  end if;

  select responder_id, shift_start, shift_end
  into v_responder_id, v_shift_start, v_shift_end
  from public.responder_duty
  where id = p_duty_id
  for update;

  if not found then
    raise exception using message = 'Roster shift not found', errcode = 'P0002';
  end if;

  delete from public.responder_duty where id = p_duty_id;

  perform public.log_admin_audit(
    'roster_shift_deleted',
    'responder_duty',
    p_duty_id,
    jsonb_build_object(
      'responder_id', v_responder_id,
      'shift_start', v_shift_start,
      'shift_end', v_shift_end
    )
  );
end;
$$;

revoke all on function public.delete_responder_roster(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.delete_responder_roster(uuid) to authenticated;

create or replace function public.admin_reassign_incident(
  p_incident_id uuid,
  p_responder_id uuid
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_previous_assignee uuid;
begin
  if auth.uid() is null
    or public.current_role() is distinct from 'admin'::public.user_role
  then
    raise exception using message = 'Administrator role required', errcode = '42501';
  end if;

  if not exists (
    select 1
    from public.profiles
    where id = p_responder_id
      and role = 'responder'
      and active
  ) then
    raise exception using message = 'Choose an active responder', errcode = '22023';
  end if;

  select assigned_to into v_previous_assignee
  from public.incidents
  where id = p_incident_id
  for update;

  if not found then
    raise exception using message = 'Incident not found', errcode = 'P0002';
  end if;

  update public.incidents
  set assigned_to = p_responder_id
  where id = p_incident_id;

  insert into public.incident_events(
    incident_id, actor_id, event_type, from_status, to_status, meta
  )
  select
    p_incident_id,
    auth.uid(),
    'manual_reassignment',
    incident.status,
    incident.status,
    jsonb_build_object(
      'from_assignee', v_previous_assignee,
      'to_assignee', p_responder_id
    )
  from public.incidents as incident
  where incident.id = p_incident_id;

  perform public.log_admin_audit(
    'incident_manual_reassigned',
    'incident',
    p_incident_id,
    jsonb_build_object(
      'previous_assignee', v_previous_assignee,
      'new_assignee', p_responder_id
    )
  );
end;
$$;

revoke all on function public.admin_reassign_incident(uuid, uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.admin_reassign_incident(uuid, uuid) to authenticated;

create or replace function public.get_admin_analytics(
  p_from timestamptz,
  p_to timestamptz
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_from timestamptz := coalesce(p_from, timezone('utc', now()) - interval '30 days');
  v_to timestamptz := coalesce(p_to, timezone('utc', now()));
  v_result jsonb;
begin
  if auth.uid() is null
    or public.current_role() is distinct from 'admin'::public.user_role
  then
    raise exception using message = 'Administrator role required', errcode = '42501';
  end if;

  if v_to <= v_from then
    raise exception using message = 'End date must be after start date', errcode = '22023';
  end if;

  select jsonb_build_object(
    'median_acknowledge_minutes',
      (
        select percentile_cont(0.5) within group (
          order by extract(epoch from (acknowledged_at - reported_at)) / 60.0
        )
        from public.incidents
        where reported_at >= v_from and reported_at < v_to
          and acknowledged_at is not null
      ),
    'median_arrive_minutes',
      (
        select percentile_cont(0.5) within group (
          order by extract(epoch from (arrived_at - reported_at)) / 60.0
        )
        from public.incidents
        where reported_at >= v_from and reported_at < v_to
          and arrived_at is not null
      ),
    'median_resolve_minutes',
      (
        select percentile_cont(0.5) within group (
          order by extract(epoch from (resolved_at - reported_at)) / 60.0
        )
        from public.incidents
        where reported_at >= v_from and reported_at < v_to
          and resolved_at is not null
      ),
    'escalation_rate',
      (
        select case
          when count(*) = 0 then 0
          else round((count(*) filter (where escalation_level > 0)::numeric / count(*)::numeric) * 100, 1)
        end
        from public.incidents
        where reported_at >= v_from and reported_at < v_to
      ),
    'appointments_today',
      (
        select count(*)
        from public.appointments
        where timezone('Asia/Kolkata', created_at)::date =
          timezone('Asia/Kolkata', now())::date
      ),
    'average_opd_wait_minutes',
      (
        select case
          when count(*) = 0 then null
          else round(avg(extract(epoch from (called_at - checked_in_at)) / 60.0)::numeric, 1)
        end
        from public.opd_queue_entries
        where checked_in_at >= v_from and checked_in_at < v_to
          and called_at is not null
      ),
    'no_show_rate',
      (
        select case
          when count(*) = 0 then 0
          else round((count(*) filter (where status = 'no_show')::numeric / count(*)::numeric) * 100, 1)
        end
        from public.appointments
        where created_at >= v_from and created_at < v_to
      ),
    'incidents_per_day',
      (
        select coalesce(jsonb_agg(row_to_json(day_row) order by day_row.day), '[]'::jsonb)
        from (
          select timezone('Asia/Kolkata', reported_at)::date as day, count(*)::integer as count
          from public.incidents
          where reported_at >= v_from and reported_at < v_to
          group by 1
        ) day_row
      ),
    'incidents_by_location',
      (
        select coalesce(jsonb_agg(row_to_json(location_row) order by location_row.count desc), '[]'::jsonb)
        from (
          select location.name, count(*)::integer as count
          from public.incidents incident
          join public.campus_locations location on location.id = incident.location_id
          where incident.reported_at >= v_from and incident.reported_at < v_to
          group by location.name
          order by count(*) desc
          limit 12
        ) location_row
      ),
    'incidents_by_hour',
      (
        select coalesce(jsonb_agg(row_to_json(hour_row) order by hour_row.hour), '[]'::jsonb)
        from (
          select extract(hour from timezone('Asia/Kolkata', reported_at))::integer as hour,
                 count(*)::integer as count
          from public.incidents
          where reported_at >= v_from and reported_at < v_to
          group by 1
        ) hour_row
      ),
    'incident_types',
      (
        select coalesce(jsonb_agg(row_to_json(type_row) order by type_row.count desc), '[]'::jsonb)
        from (
          select type::text as name, count(*)::integer as count
          from public.incidents
          where reported_at >= v_from and reported_at < v_to
          group by type
        ) type_row
      ),
    'average_opd_wait_by_day',
      (
        select coalesce(jsonb_agg(row_to_json(wait_row) order by wait_row.day), '[]'::jsonb)
        from (
          select timezone('Asia/Kolkata', checked_in_at)::date as day,
                 round(avg(extract(epoch from (called_at - checked_in_at)) / 60.0)::numeric, 1) as minutes
          from public.opd_queue_entries
          where checked_in_at >= v_from and checked_in_at < v_to
            and called_at is not null
          group by 1
        ) wait_row
      )
  ) into v_result;

  return v_result;
end;
$$;

revoke all on function public.get_admin_analytics(timestamptz, timestamptz)
  from public, anon, authenticated, service_role;
grant execute on function public.get_admin_analytics(timestamptz, timestamptz)
  to authenticated;

create or replace function public.save_escalation_rules(
  p_incident_type public.incident_type,
  p_rules jsonb
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_rule jsonb;
  v_level integer := 0;
  v_timeout_text text;
  v_timeout integer;
  v_target_text text;
  v_target public.user_role;
  v_lock_key text := coalesce(p_incident_type::text, 'all');
begin
  if auth.uid() is null
    or public.current_role() is distinct from 'admin'::public.user_role
  then
    raise exception using message = 'Administrator role required', errcode = '42501';
  end if;

  if p_rules is null or jsonb_typeof(p_rules) <> 'array' then
    raise exception using message = 'Escalation rules must be an array', errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended('campuscare:escalation-rules:' || v_lock_key, 0)
  );

  for v_rule in
    select item.value
    from jsonb_array_elements(p_rules) with ordinality as item(value, position)
    order by item.position
  loop
    v_level := v_level + 1;
    v_timeout_text := v_rule ->> 'ack_timeout_seconds';
    v_target_text := v_rule ->> 'escalate_to_role';

    if jsonb_typeof(v_rule) <> 'object'
      or v_timeout_text is null
      or v_timeout_text !~ '^[0-9]{1,4}$'
      or v_target_text is null
      or v_target_text not in ('responder', 'admin')
    then
      raise exception using message = 'An escalation rule is invalid', errcode = '22023';
    end if;

    v_timeout := v_timeout_text::integer;
    if v_timeout < 30 or v_timeout > 900 then
      raise exception using
        message = 'Acknowledgement timeout must be between 30 and 900 seconds',
        errcode = '22023';
    end if;

    v_target := v_target_text::public.user_role;

    if p_incident_type is null then
      insert into public.escalation_rules (
        incident_type, level, ack_timeout_seconds, escalate_to_role
      )
      values (null, v_level, v_timeout, v_target)
      on conflict (level) where incident_type is null
      do update set
        ack_timeout_seconds = excluded.ack_timeout_seconds,
        escalate_to_role = excluded.escalate_to_role;
    else
      insert into public.escalation_rules (
        incident_type, level, ack_timeout_seconds, escalate_to_role
      )
      values (p_incident_type, v_level, v_timeout, v_target)
      on conflict (incident_type, level)
      do update set
        ack_timeout_seconds = excluded.ack_timeout_seconds,
        escalate_to_role = excluded.escalate_to_role;
    end if;
  end loop;

  delete from public.escalation_rules as rule
  where rule.incident_type is not distinct from p_incident_type
    and rule.level > v_level;

  perform public.log_admin_audit(
    'escalation_rules_updated',
    'escalation_rules',
    null,
    jsonb_build_object(
      'incident_type', p_incident_type,
      'level_count', v_level,
      'rules', p_rules
    )
  );
end;
$$;

revoke all on function public.save_escalation_rules(public.incident_type, jsonb)
  from public, anon, authenticated, service_role;
grant execute on function public.save_escalation_rules(public.incident_type, jsonb)
  to authenticated;

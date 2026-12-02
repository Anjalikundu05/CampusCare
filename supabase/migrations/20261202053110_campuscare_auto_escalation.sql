create extension if not exists pg_cron;

alter table public.escalation_rules
  add constraint escalation_rules_ack_timeout_range
  check (ack_timeout_seconds between 30 and 900),
  add constraint escalation_rules_target_role_valid
  check (escalate_to_role in ('responder', 'admin'));

create or replace function public.assert_escalation_rule_levels(
  p_incident_type public.incident_type
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_count bigint;
  v_min_level integer;
  v_max_level integer;
begin
  select count(*), min(rule.level), max(rule.level)
  into v_count, v_min_level, v_max_level
  from public.escalation_rules as rule
  where rule.incident_type is not distinct from p_incident_type;

  if v_count > 0 and (v_min_level <> 1 or v_max_level <> v_count) then
    raise exception using
      message = 'Escalation rule levels must be contiguous and start at one',
      errcode = '23514';
  end if;
end;
$$;

revoke all on function public.assert_escalation_rule_levels(
  public.incident_type
) from public, anon, authenticated, service_role;

create or replace function public.validate_escalation_rule_levels()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    perform public.assert_escalation_rule_levels(new.incident_type);
  elsif tg_op = 'DELETE' then
    perform public.assert_escalation_rule_levels(old.incident_type);
  elsif old.incident_type is distinct from new.incident_type then
    perform public.assert_escalation_rule_levels(old.incident_type);
    perform public.assert_escalation_rule_levels(new.incident_type);
  else
    perform public.assert_escalation_rule_levels(new.incident_type);
  end if;

  return null;
end;
$$;

revoke all on function public.validate_escalation_rule_levels()
  from public, anon, authenticated, service_role;

create constraint trigger escalation_rules_levels_contiguous
after insert or update or delete on public.escalation_rules
deferrable initially deferred
for each row
execute function public.validate_escalation_rule_levels();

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
        incident_type,
        level,
        ack_timeout_seconds,
        escalate_to_role
      )
      values (null, v_level, v_timeout, v_target)
      on conflict (level) where incident_type is null
      do update set
        ack_timeout_seconds = excluded.ack_timeout_seconds,
        escalate_to_role = excluded.escalate_to_role;
    else
      insert into public.escalation_rules (
        incident_type,
        level,
        ack_timeout_seconds,
        escalate_to_role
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
end;
$$;

revoke all on function public.save_escalation_rules(
  public.incident_type,
  jsonb
) from public, anon, authenticated, service_role;
grant execute on function public.save_escalation_rules(
  public.incident_type,
  jsonb
) to authenticated;

create or replace function public.process_escalations_at(
  p_now timestamptz
)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_jwt_role text := coalesce(
    current_setting('request.jwt.claim.role', true),
    ''
  );
  v_now timestamptz;
  v_incident record;
  v_rule public.escalation_rules%rowtype;
  v_last_escalated_at timestamptz;
  v_new_assignee uuid;
  v_new_role public.user_role;
  v_previous_role public.user_role;
  v_is_admin_fallback boolean;
  v_next_level integer;
  v_processed_count integer := 0;
begin
  if v_jwt_role <> 'service_role'
    and session_user not in ('postgres', 'supabase_admin')
  then
    raise exception using message = 'Service role required', errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended('campuscare:responder-assignment', 0)
  );
  v_now := coalesce(p_now, clock_timestamp());

  for v_incident in
    select
      incident.id,
      incident.type,
      incident.status,
      incident.assigned_to,
      incident.escalation_level,
      incident.reported_at
    from public.incidents as incident
    where incident.status in ('reported', 'escalated')
      and incident.acknowledged_at is null
    order by incident.reported_at, incident.id
    for update
  loop
    v_next_level := v_incident.escalation_level + 1;
    v_new_assignee := null;
    v_new_role := null;
    v_previous_role := null;
    v_is_admin_fallback := false;

    select rule.*
    into v_rule
    from public.escalation_rules as rule
    where rule.level = v_next_level
      and (rule.incident_type = v_incident.type or rule.incident_type is null)
    order by (rule.incident_type is null), rule.id
    limit 1
    for share;

    if not found then
      continue;
    end if;

    select coalesce(max(event.created_at), v_incident.reported_at)
    into v_last_escalated_at
    from public.incident_events as event
    where event.incident_id = v_incident.id
      and event.event_type = 'escalated';

    if v_last_escalated_at
      + make_interval(secs => v_rule.ack_timeout_seconds) > v_now
    then
      continue;
    end if;

    select profile.role
    into v_previous_role
    from public.profiles as profile
    where profile.id = v_incident.assigned_to;

    if v_rule.escalate_to_role = 'responder' then
      select duty.responder_id
      into v_new_assignee
      from public.responder_duty as duty
      join public.profiles as responder
        on responder.id = duty.responder_id
       and responder.role = 'responder'
      where duty.responder_id is distinct from v_incident.assigned_to
        and duty.shift_start <= v_now
        and duty.shift_end > v_now
      order by duty.priority_order, duty.shift_start, duty.id
      limit 1;

      if v_new_assignee is null then
        select profile.id
        into v_new_assignee
        from public.profiles as profile
        where profile.role = 'admin'
          and profile.id is distinct from v_incident.assigned_to
        order by profile.created_at, profile.id
        limit 1;

        v_is_admin_fallback := v_new_assignee is not null;
      end if;
    else
      select profile.id
      into v_new_assignee
      from public.profiles as profile
      where profile.role = v_rule.escalate_to_role
        and profile.id is distinct from v_incident.assigned_to
      order by profile.created_at, profile.id
      limit 1;
    end if;

    if v_new_assignee is null then
      continue;
    end if;

    select profile.role
    into v_new_role
    from public.profiles as profile
    where profile.id = v_new_assignee;

    update public.incidents as incident
    set
      assigned_to = v_new_assignee,
      escalation_level = v_next_level,
      status = 'escalated'
    where incident.id = v_incident.id
      and incident.status in ('reported', 'escalated')
      and incident.acknowledged_at is null;

    if not found then
      continue;
    end if;

    insert into public.incident_events (
      incident_id,
      actor_id,
      event_type,
      from_status,
      to_status,
      meta,
      created_at
    )
    values (
      v_incident.id,
      null,
      'escalated',
      v_incident.status,
      'escalated',
      jsonb_build_object(
        'previous_assignee_id', v_incident.assigned_to,
        'new_assignee_id', v_new_assignee,
        'reason', 'acknowledgement_timeout',
        'escalation_level', v_next_level,
        'ack_timeout_seconds', v_rule.ack_timeout_seconds,
        'target_role', v_rule.escalate_to_role::text,
        'admin_fallback', v_is_admin_fallback
      ),
      clock_timestamp()
    );

    insert into public.notifications (user_id, type, title, body, link)
    values (
      v_new_assignee,
      'incident_escalated',
      'Campus incident escalated to you',
      'An unacknowledged campus incident was routed to you.',
      case when v_new_role = 'admin' then '/admin' else '/responder' end
    );

    insert into public.notifications (user_id, type, title, body, link)
    select
      profile.id,
      'incident_escalated',
      'Campus incident escalation requires oversight',
      'An unacknowledged campus incident has reached a new escalation level.',
      '/admin'
    from public.profiles as profile
    where profile.role = 'admin'
      and profile.id is distinct from v_new_assignee;

    if v_incident.assigned_to is not null
      and v_incident.assigned_to is distinct from v_new_assignee
    then
      insert into public.notifications (user_id, type, title, body, link)
      values (
        v_incident.assigned_to,
        'incident_escalated',
        'Campus incident reassigned',
        'The unacknowledged campus incident was reassigned after its acknowledgement timeout.',
        case when v_previous_role = 'admin' then '/admin' else '/responder' end
      );
    end if;

    v_processed_count := v_processed_count + 1;
  end loop;

  return v_processed_count;
end;
$$;

revoke all on function public.process_escalations_at(timestamptz)
  from public, anon, authenticated, service_role;

create or replace function public.process_escalations()
returns integer
language sql
security definer
set search_path = public, pg_temp
as $$
  select public.process_escalations_at(null);
$$;

revoke all on function public.process_escalations()
  from public, anon, authenticated, service_role;
grant execute on function public.process_escalations() to service_role;

do $$
begin
  if not exists (
    select 1
    from cron.job
    where jobname = 'campuscare-process-escalations'
      and database = current_database()
  ) then
    perform cron.schedule(
      'campuscare-process-escalations',
      '30 seconds',
      'select public.process_escalations();'
    );
  end if;
end;
$$;

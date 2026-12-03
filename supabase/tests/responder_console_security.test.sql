create extension if not exists pgtap with schema extensions;

begin;
select extensions.plan(9);
select extensions.lives_ok($$do $setup$
declare
  reporter_id uuid := gen_random_uuid();
  responder_a uuid := gen_random_uuid();
  responder_b uuid := gen_random_uuid();
  admin_id uuid := gen_random_uuid();
  location_id uuid := gen_random_uuid();
  incident_reassign uuid := gen_random_uuid();
  incident_acknowledged uuid := gen_random_uuid();
  incident_fallback uuid := gen_random_uuid();
begin
  perform set_config('campuscare.responder.reporter', reporter_id::text, true);
  perform set_config('campuscare.responder.a', responder_a::text, true);
  perform set_config('campuscare.responder.b', responder_b::text, true);
  perform set_config('campuscare.responder.admin', admin_id::text, true);
  perform set_config('campuscare.responder.location', location_id::text, true);
  perform set_config('campuscare.responder.incident_reassign', incident_reassign::text, true);
  perform set_config('campuscare.responder.incident_acknowledged', incident_acknowledged::text, true);
  perform set_config('campuscare.responder.incident_fallback', incident_fallback::text, true);

  insert into auth.users (
    id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  )
  values
    (reporter_id, 'authenticated', 'authenticated', reporter_id::text || '@responder-test.invalid', '', now(),
      '{"provider":"email","providers":["email"]}', '{"full_name":"Isha Nair","phone":"+91 90000 10001"}', now(), now()),
    (responder_a, 'authenticated', 'authenticated', responder_a::text || '@responder-test.invalid', '', now(),
      '{"provider":"email","providers":["email"]}', '{"full_name":"Riya Shah"}', now(), now()),
    (responder_b, 'authenticated', 'authenticated', responder_b::text || '@responder-test.invalid', '', now(),
      '{"provider":"email","providers":["email"]}', '{"full_name":"Dev Menon"}', now(), now()),
    (admin_id, 'authenticated', 'authenticated', admin_id::text || '@responder-test.invalid', '', now(),
      '{"provider":"email","providers":["email"]}', '{"full_name":"Aarav Kulkarni"}', now(), now());

  update public.profiles
  set role = 'responder'
  where id in (responder_a, responder_b);

  update public.profiles set role = 'admin' where id = admin_id;
  perform set_config(
    'campuscare.responder.admin',
    (
      select profile.id::text
      from public.profiles as profile
      where profile.role = 'admin'
      order by profile.created_at, profile.id
      limit 1
    ),
    true
  );

  insert into public.campus_locations (id, name, zone)
  values (location_id, 'Responder Console Test Point', 'Central Campus');

  update public.responder_duty as duty
  set
    shift_start = clock_timestamp() + interval '1 day',
    shift_end = clock_timestamp() + interval '1 day 1 hour'
  where duty.shift_start <= clock_timestamp()
    and duty.shift_end > clock_timestamp()
    and duty.responder_id not in (responder_a, responder_b);

  insert into public.escalation_rules (
    incident_type, level, ack_timeout_seconds, escalate_to_role
  )
  values
    ('injury', 1, 60, 'responder'),
    ('injury', 2, 90, 'admin')
  on conflict (incident_type, level)
  do update set
    ack_timeout_seconds = excluded.ack_timeout_seconds,
    escalate_to_role = excluded.escalate_to_role;

  insert into public.responder_duty (
    responder_id, shift_start, shift_end, priority_order
  )
  values
    (responder_a, clock_timestamp() - interval '1 hour', clock_timestamp() + interval '1 hour', 1),
    (responder_b, clock_timestamp() - interval '1 hour', clock_timestamp() + interval '1 hour', 2);

  insert into public.incidents (
    id, reporter_id, type, location_id, assigned_to, status, escalation_level
  )
  values
    (incident_reassign, reporter_id, 'injury', location_id, responder_a, 'escalated', 1),
    (incident_acknowledged, reporter_id, 'other', location_id, responder_a, 'acknowledged', 0),
    (incident_fallback, reporter_id, 'medical', location_id, responder_b, 'reported', 0);
end;
$setup$;$$, 'Assertion group: setup');

set local role authenticated;
select set_config('request.jwt.claim.sub', current_setting('campuscare.responder.reporter'), true);
select set_config(
  'request.jwt.claims',
  jsonb_build_object('sub', current_setting('campuscare.responder.reporter'), 'role', 'authenticated')::text,
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select extensions.lives_ok($$do $patient_denied$
declare
  rejected boolean := false;
begin
  begin
    perform public.set_responder_duty(false, null);
  exception when others then
    rejected := sqlerrm = 'Responder role required';
  end;
  if not rejected then
    raise exception 'Patient was allowed to change responder duty';
  end if;

  rejected := false;
  begin
    perform public.update_responder_incident_status(
      current_setting('campuscare.responder.incident_reassign')::uuid,
      'acknowledged',
      null,
      null
    );
  exception when others then
    rejected := sqlerrm = 'Responder role required';
  end;
  if not rejected then
    raise exception 'Patient was allowed to perform a responder action';
  end if;

  rejected := false;
  begin
    perform public.update_responder_incident_status(
      current_setting('campuscare.responder.incident_reassign')::uuid,
      'resolved',
      'handled_on_site',
      null
    );
  exception when others then
    rejected := sqlerrm = 'Responder role required';
  end;
  if not rejected then
    raise exception 'Patient was allowed to resolve an incident';
  end if;
end;
$patient_denied$;$$, 'Assertion group: patient_denied');

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', current_setting('campuscare.responder.a'), true);
select set_config(
  'request.jwt.claims',
  jsonb_build_object('sub', current_setting('campuscare.responder.a'), 'role', 'authenticated')::text,
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select extensions.is(
  (
    select incident.ack_timeout_seconds
    from public.get_responder_incidents(
      false,
      current_setting('campuscare.responder.incident_reassign')::uuid
    ) as incident
  ),
  90,
  'level-1 incident uses the level-2 acknowledgement timeout, not the level-1 timeout'
);

select extensions.lives_ok($$do $responder_a_tests$
declare
  incident_reassign uuid := current_setting('campuscare.responder.incident_reassign')::uuid;
  incident_acknowledged uuid := current_setting('campuscare.responder.incident_acknowledged')::uuid;
  duty_result record;
  duty_status record;
  rejected boolean;
begin
  if (
    select incident.ack_timeout_seconds
    from public.get_responder_incidents(false, incident_reassign) as incident
  ) is distinct from 90 then
    raise exception 'Responder incident did not return the next escalation rule timeout';
  end if;

  if (select count(*) from public.incidents where id = incident_reassign) <> 1
    or (select count(*) from public.incidents where id = current_setting('campuscare.responder.incident_fallback')::uuid) <> 0
  then
    raise exception 'Responder incident isolation failed';
  end if;

  select * into duty_result from public.set_responder_duty(false, null);
  if duty_result.is_on_duty or duty_result.reassigned_count <> 1 then
    raise exception 'Off-duty transition did not report the reassigned incident';
  end if;

  if exists (
    select 1
    from public.incidents
    where id = incident_reassign
  ) then
    raise exception 'Former responder can read an incident after reassignment';
  end if;

  if (select assigned_to from public.incidents where id = incident_acknowledged)
      is distinct from current_setting('campuscare.responder.a')::uuid
    or (select status from public.incidents where id = incident_acknowledged) <> 'acknowledged'
  then
    raise exception 'Off-duty transition changed an acknowledged incident';
  end if;

  select * into duty_status from public.get_responder_duty_status();
  if duty_status.is_on_duty or duty_status.server_now is null then
    raise exception 'Duty status RPC returned an incorrect current status';
  end if;

  if (select count(*) from public.get_responder_incidents(false, incident_reassign)) <> 0 then
    raise exception 'Former assignee can still read a reassigned incident through the responder RPC';
  end if;

  rejected := false;
  begin
    perform public.update_responder_incident_status(
      incident_reassign, 'acknowledged', null, null
    );
  exception when others then
    rejected := sqlerrm = 'Incident is unavailable to this responder';
  end;
  if not rejected then
    raise exception 'Former assignee was allowed to acknowledge a reassigned incident';
  end if;

  select * into duty_result
  from public.set_responder_duty(true, clock_timestamp() + interval '4 hours');
  if not duty_result.is_on_duty or duty_result.shift_end_at is null then
    raise exception 'Responder could not start a shift with a valid end time';
  end if;
end;
$responder_a_tests$;$$, 'Assertion group: responder_a_tests');

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', current_setting('campuscare.responder.b'), true);
select set_config(
  'request.jwt.claims',
  jsonb_build_object('sub', current_setting('campuscare.responder.b'), 'role', 'authenticated')::text,
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select extensions.lives_ok($$do $responder_b_transition_tests$
declare
  target_incident_id uuid := current_setting('campuscare.responder.incident_reassign')::uuid;
  rejected boolean;
begin
  if not exists (
    select 1
    from public.incidents
    where id = target_incident_id
      and assigned_to = auth.uid()
      and status = 'escalated'
  ) then
    raise exception 'Reassigned incident is not visible to its new responder';
  end if;

  if not exists (
    select 1 from public.incident_events as event
    where event.incident_id = target_incident_id
      and event.event_type = 'assignment_changed'
      and event.meta ->> 'reason' = 'responder_off_duty'
      and event.meta ->> 'new_assignee_id' = auth.uid()::text
  ) then
    raise exception 'Reassignment event was not recorded for the new responder';
  end if;

  if not exists (
    select 1 from public.notifications
    where user_id = auth.uid()
      and type = 'incident_reported'
      and title = 'Incident reassigned to you'
  ) then
    raise exception 'New responder cannot read their reassignment notification';
  end if;

  if not exists (
    select 1
    from public.get_responder_incidents(false, target_incident_id) as incident
    where incident.reporter_name = 'Isha Nair'
      and incident.reporter_phone = '+91 90000 10001'
  ) then
    raise exception 'Assigned responder could not read authorized reporter contact details';
  end if;

  rejected := false;
  begin
    perform public.update_responder_incident_status(
      target_incident_id, 'en_route', null, null
    );
  exception when others then
    rejected := sqlerrm = 'Incident status changed or action is not allowed';
  end;
  if not rejected then
    raise exception 'Invalid reported-to-en-route transition was accepted';
  end if;

  perform public.update_responder_incident_status(
    target_incident_id, 'acknowledged', null, null
  );
  perform public.update_responder_incident_status(
    target_incident_id, 'en_route', null, null
  );
  perform public.update_responder_incident_status(
    target_incident_id, 'on_scene', null, null
  );

  rejected := false;
  begin
    perform public.update_responder_incident_status(
      target_incident_id, 'resolved', null, null
    );
  exception when others then
    rejected := sqlerrm = 'A valid resolution category is required';
  end;
  if not rejected then
    raise exception 'Resolve accepted a missing outcome category';
  end if;

  rejected := false;
  begin
    perform public.update_responder_incident_status(
      target_incident_id, 'resolved', 'diagnosis', null
    );
  exception when others then
    rejected := sqlerrm = 'A valid resolution category is required';
  end;
  if not rejected then
    raise exception 'Resolve accepted an unsupported outcome category';
  end if;

  rejected := false;
  begin
    update public.incidents set status = 'resolved' where id = target_incident_id;
  exception when others then
    rejected := sqlerrm = 'Incident status transition is not allowed';
  end;
  if not rejected then
    raise exception 'Direct status update bypassed the secure resolution action';
  end if;

  perform public.update_responder_incident_status(
    target_incident_id, 'resolved', 'handled_on_site', 'Campus response coordinated'
  );

  if (select status from public.incidents where id = target_incident_id) <> 'resolved'
    or (select resolution_category from public.incidents where id = target_incident_id) <> 'handled_on_site'
    or (select resolved_at from public.incidents where id = target_incident_id) is null
  then
    raise exception 'Valid resolution did not persist its outcome and timestamp';
  end if;

  if not exists (
    select 1
    from public.get_responder_incidents(true, null) as incident
    where incident.incident_id = target_incident_id
  ) then
    raise exception 'Resolved incident is missing from responder history';
  end if;

  if not exists (
    select 1 from public.incident_events as event
    where event.incident_id = target_incident_id
      and event.event_type = 'status_changed'
      and event.to_status = 'resolved'
      and event.meta ->> 'resolution_category' = 'handled_on_site'
  ) then
    raise exception 'Status trigger did not record the resolution outcome';
  end if;

  rejected := false;
  begin
    perform public.update_responder_incident_status(
      target_incident_id, 'acknowledged', null, null
    );
  exception when others then
    rejected := sqlerrm = 'Incident status changed or action is not allowed';
  end;
  if not rejected then
    raise exception 'Duplicate or conflicting transition was accepted';
  end if;
end;
$responder_b_transition_tests$;$$, 'Assertion group: responder_b_transition_tests');

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', current_setting('campuscare.responder.a'), true);
select set_config(
  'request.jwt.claims',
  jsonb_build_object('sub', current_setting('campuscare.responder.a'), 'role', 'authenticated')::text,
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select extensions.lives_ok($$do $responder_a_final_shift$
begin
  perform public.set_responder_duty(false, null);
end;
$responder_a_final_shift$;$$, 'Assertion group: responder_a_final_shift');

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', current_setting('campuscare.responder.b'), true);
select set_config(
  'request.jwt.claims',
  jsonb_build_object('sub', current_setting('campuscare.responder.b'), 'role', 'authenticated')::text,
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select extensions.lives_ok($$do $fallback_tests$
declare
  fallback_id uuid := current_setting('campuscare.responder.incident_fallback')::uuid;
  duty_result record;
begin
  select * into duty_result from public.set_responder_duty(false, null);
  if duty_result.is_on_duty or duty_result.reassigned_count <> 1 then
    raise exception 'Responder off-duty transition did not reassign the fallback incident';
  end if;
end;
$fallback_tests$;$$, 'Assertion group: fallback_tests');

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', current_setting('campuscare.responder.admin'), true);
select set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub',
    current_setting('campuscare.responder.admin'),
    'role',
    'authenticated'
  )::text,
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select extensions.lives_ok($$do $fallback_verification$
declare
  fallback_id uuid := current_setting('campuscare.responder.incident_fallback')::uuid;
begin
  if (select assigned_to from public.incidents where id = fallback_id)
      is distinct from current_setting('campuscare.responder.admin')::uuid
    or (select escalation_level from public.incidents where id = fallback_id) <> 1
  then
    raise exception 'No-responder duty-off fallback did not assign the admin at escalation level one';
  end if;

  if (
    select count(*) from public.notifications
    where user_id = current_setting('campuscare.responder.admin')::uuid
      and type = 'incident_reported'
      and link = '/emergency/' || fallback_id::text
  ) <> 1 then
    raise exception 'Admin fallback notification did not link to its incident';
  end if;
end;
$fallback_verification$;$$, 'Assertion group: fallback_verification');

reset role;
select extensions.lives_ok($$do $privilege_tests$
begin
  if has_function_privilege(
    'anon',
    'public.get_responder_incidents(boolean,uuid)',
    'EXECUTE'
  ) or has_function_privilege(
    'anon',
    'public.get_responder_duty_status()',
    'EXECUTE'
  ) or has_function_privilege(
    'anon',
    'public.set_responder_duty(boolean,timestamptz)',
    'EXECUTE'
  ) or has_function_privilege(
    'anon',
    'public.update_responder_incident_status(uuid,text,text,text)',
    'EXECUTE'
  ) then
    raise exception 'Anonymous users can execute responder-only RPCs';
  end if;

  if not has_function_privilege(
    'authenticated',
    'public.get_responder_incidents(boolean,uuid)',
    'EXECUTE'
  ) then
    raise exception 'Authenticated responder RPC grant is missing';
  end if;
end;
$privilege_tests$;$$, 'Assertion group: privilege_tests');

select * from extensions.finish();
rollback;

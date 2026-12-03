create extension if not exists pgtap with schema extensions;

begin;
select extensions.plan(6);
select extensions.lives_ok($$do $setup$
declare
  reporter_id uuid := gen_random_uuid();
  responder_first uuid := gen_random_uuid();
  responder_second uuid := gen_random_uuid();
  admin_first uuid := gen_random_uuid();
  admin_second uuid := gen_random_uuid();
  location_id uuid := gen_random_uuid();
  incident_before uuid := gen_random_uuid();
  incident_after uuid := gen_random_uuid();
  incident_acknowledged uuid := gen_random_uuid();
begin
  perform set_config('campuscare.escalation.reporter', reporter_id::text, true);
  perform set_config('campuscare.escalation.responder_first', responder_first::text, true);
  perform set_config('campuscare.escalation.responder_second', responder_second::text, true);
  perform set_config('campuscare.escalation.admin_first', admin_first::text, true);
  perform set_config('campuscare.escalation.admin_second', admin_second::text, true);
  perform set_config('campuscare.escalation.location', location_id::text, true);
  perform set_config('campuscare.escalation.incident_before', incident_before::text, true);
  perform set_config('campuscare.escalation.incident_after', incident_after::text, true);
  perform set_config('campuscare.escalation.incident_acknowledged', incident_acknowledged::text, true);

  -- Keep the global processor scoped to incidents created by this transaction.
  update public.incidents
  set acknowledged_at = clock_timestamp()
  where status in ('reported', 'escalated')
    and acknowledged_at is null;

  insert into auth.users (
    id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  )
  values
    (reporter_id, 'authenticated', 'authenticated', reporter_id::text || '@escalation-test.invalid', '', now(),
      '{"provider":"email","providers":["email"]}', '{"full_name":"Isha Nair"}', now(), now()),
    (responder_first, 'authenticated', 'authenticated', responder_first::text || '@escalation-test.invalid', '', now(),
      '{"provider":"email","providers":["email"]}', '{"full_name":"Riya Shah"}', now(), now()),
    (responder_second, 'authenticated', 'authenticated', responder_second::text || '@escalation-test.invalid', '', now(),
      '{"provider":"email","providers":["email"]}', '{"full_name":"Dev Menon"}', now(), now()),
    (admin_first, 'authenticated', 'authenticated', admin_first::text || '@escalation-test.invalid', '', now(),
      '{"provider":"email","providers":["email"]}', '{"full_name":"Aarav Kulkarni"}', now(), now()),
    (admin_second, 'authenticated', 'authenticated', admin_second::text || '@escalation-test.invalid', '', now(),
      '{"provider":"email","providers":["email"]}', '{"full_name":"Meera Iyer"}', now(), now());

  update public.profiles
  set role = 'responder'
  where id in (responder_first, responder_second);

  update public.profiles
  set role = 'admin'
  where id in (admin_first, admin_second);

  update public.profiles
  set created_at = clock_timestamp() + interval '1 day'
  where role = 'admin'
    and id not in (admin_first, admin_second);

  update public.responder_duty as duty
  set
    shift_start = clock_timestamp() + interval '1 day',
    shift_end = clock_timestamp() + interval '1 day 1 hour'
  where duty.shift_start <= clock_timestamp()
    and duty.shift_end > clock_timestamp()
    and duty.responder_id not in (responder_first, responder_second);

  update public.profiles
  set created_at = clock_timestamp() - interval '2 minutes'
  where id = admin_first;

  update public.profiles
  set created_at = clock_timestamp() - interval '1 minute'
  where id = admin_second;

  insert into public.campus_locations (id, name, zone)
  values (location_id, 'Escalation Test Point', 'Central Campus');

  insert into public.responder_duty (
    responder_id, shift_start, shift_end, priority_order
  )
  values
    (responder_first, clock_timestamp() - interval '1 hour', clock_timestamp() + interval '4 hours', 1),
    (responder_second, clock_timestamp() - interval '1 hour', clock_timestamp() + interval '4 hours', 2);

  insert into public.escalation_rules (
    incident_type, level, ack_timeout_seconds, escalate_to_role
  )
  values
    (null, 1, 60, 'responder'),
    (null, 2, 60, 'admin');

  insert into public.incidents (
    id, reporter_id, type, location_id, assigned_to, status, reported_at
  )
  values
    (
      incident_before,
      reporter_id,
      'medical',
      location_id,
      responder_first,
      'reported',
      clock_timestamp() - interval '30 seconds'
    ),
    (
      incident_after,
      reporter_id,
      'medical',
      location_id,
      responder_first,
      'reported',
      clock_timestamp() - interval '2 minutes'
    ),
    (
      incident_acknowledged,
      reporter_id,
      'injury',
      location_id,
      responder_first,
      'reported',
      clock_timestamp() - interval '2 minutes'
    );
end;
$setup$;$$, 'Assertion group: setup');

set local role service_role;
select set_config('request.jwt.claim.role', 'service_role', true);
select set_config(
  'request.jwt.claims',
  '{"role":"service_role"}',
  true
);

select extensions.lives_ok($$do $timeout_tests$
declare
  escalated_count integer;
begin
  escalated_count := public.process_escalations();

  if escalated_count <> 2 then
    raise exception 'Expected only the two backdated incidents to escalate, found %', escalated_count;
  end if;

  if (
    select status from public.incidents
    where id = current_setting('campuscare.escalation.incident_before')::uuid
  ) <> 'reported'
    or (
      select escalation_level from public.incidents
      where id = current_setting('campuscare.escalation.incident_before')::uuid
    ) <> 0
  then
    raise exception 'An incident escalated before its acknowledgement timeout';
  end if;

  if (
    select count(*) from public.incident_events
    where incident_id = current_setting('campuscare.escalation.incident_after')::uuid
      and event_type = 'escalated'
  ) <> 1
    or (
      select assigned_to from public.incidents
      where id = current_setting('campuscare.escalation.incident_after')::uuid
    ) is distinct from current_setting('campuscare.escalation.responder_second')::uuid
    or (
      select escalation_level from public.incidents
      where id = current_setting('campuscare.escalation.incident_after')::uuid
    ) <> 1
    or (
      select status from public.incidents
      where id = current_setting('campuscare.escalation.incident_after')::uuid
    ) <> 'escalated'
  then
    raise exception 'An overdue incident did not escalate exactly once to the next on-duty responder';
  end if;

  if (
    select count(*) from public.incident_events
    where incident_id = current_setting('campuscare.escalation.incident_after')::uuid
      and event_type = 'escalated'
      and meta ->> 'previous_assignee_id' =
          current_setting('campuscare.escalation.responder_first')
      and meta ->> 'new_assignee_id' =
          current_setting('campuscare.escalation.responder_second')
      and meta ->> 'from' =
          current_setting('campuscare.escalation.responder_first')
      and meta ->> 'to' =
          current_setting('campuscare.escalation.responder_second')
      and meta ->> 'reason' = 'acknowledgement_timeout'
  ) <> 1
  then
    raise exception 'Escalation event metadata did not record from, to, and the timeout reason';
  end if;

  if (
    select count(*) from public.incident_events
    where incident_id = current_setting('campuscare.escalation.incident_after')::uuid
      and event_type = 'escalated'
  ) <> 1
  then
    raise exception 'A repeated processing pass created a duplicate escalation';
  end if;

  if public.process_escalations() <> 0 then
    raise exception 'A repeated processing call escalated an incident before its next timeout';
  end if;

  if not exists (
    select 1 from public.notifications
    where user_id = current_setting('campuscare.escalation.responder_first')::uuid
      and type = 'incident_escalated'
      and title = 'Campus incident reassigned'
  ) or not exists (
    select 1 from public.notifications
    where user_id = current_setting('campuscare.escalation.responder_second')::uuid
      and type = 'incident_escalated'
      and title = 'Campus incident escalated to you'
  ) or not exists (
    select 1 from public.notifications
    where user_id = current_setting('campuscare.escalation.admin_first')::uuid
      and type = 'incident_escalated'
      and title = 'Campus incident escalation requires oversight'
  )
  then
    raise exception 'Previous assignee, next assignee, or admin notification is missing';
  end if;

  if not exists (
    select 1
    from pg_locks
    where locktype = 'advisory'
      and pid = pg_backend_pid()
      and mode = 'ExclusiveLock'
      and granted
  ) then
    raise exception 'Processor did not hold its transaction-scoped assignment lock';
  end if;
end;
$timeout_tests$;$$, 'Assertion group: timeout_tests');

reset role;
update public.incidents
set status = 'cancelled'
where id = current_setting('campuscare.escalation.incident_before')::uuid;

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  current_setting('campuscare.escalation.responder_second'),
  true
);
select set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub', current_setting('campuscare.escalation.responder_second'),
    'role', 'authenticated'
  )::text,
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select extensions.lives_ok($$do $acknowledgement_test$
begin
  perform public.update_responder_incident_status(
    current_setting('campuscare.escalation.incident_acknowledged')::uuid,
    'acknowledged',
    null,
    null
  );
end;
$acknowledgement_test$;$$, 'Assertion group: acknowledgement_test');

reset role;
select set_config('request.jwt.claim.role', 'service_role', true);
select set_config(
  'request.jwt.claims',
  '{"role":"service_role"}',
  true
);

select extensions.lives_ok($$do $next_level_tests$
declare
  incident_after uuid := current_setting('campuscare.escalation.incident_after')::uuid;
  incident_acknowledged uuid := current_setting('campuscare.escalation.incident_acknowledged')::uuid;
  escalated_count integer;
begin
  escalated_count := public.process_escalations_at(
    clock_timestamp() + interval '61 seconds'
  );

  if escalated_count <> 1
    or (select assigned_to from public.incidents where id = incident_after)
      is distinct from current_setting('campuscare.escalation.admin_first')::uuid
    or (select escalation_level from public.incidents where id = incident_after) <> 2
  then
    raise exception 'Second escalation did not reach the configured administrator';
  end if;

  if (
    select count(*) from public.incident_events
    where incident_id = incident_after
      and event_type = 'escalated'
  ) <> 2
  then
    raise exception 'Expected exactly two escalation events after the second level';
  end if;

  if not exists (
    select 1 from public.notifications
    where user_id = current_setting('campuscare.escalation.responder_second')::uuid
      and type = 'incident_escalated'
      and title = 'Campus incident reassigned'
  ) or not exists (
    select 1 from public.notifications
    where user_id = current_setting('campuscare.escalation.admin_first')::uuid
      and type = 'incident_escalated'
      and title = 'Campus incident escalated to you'
  ) or not exists (
    select 1 from public.notifications
    where user_id = current_setting('campuscare.escalation.admin_second')::uuid
      and type = 'incident_escalated'
      and title = 'Campus incident escalation requires oversight'
  )
  then
    raise exception 'Second-level assignee, previous assignee, or admin notification is missing';
  end if;

  perform public.process_escalations_at(
    clock_timestamp() + interval '61 seconds'
  );

  if (
    select count(*) from public.incident_events
    where incident_id = incident_after
      and event_type = 'escalated'
  ) <> 2
  then
    raise exception 'Repeated processing created an extra escalation event';
  end if;

  if (
    select status from public.incidents where id = incident_acknowledged
  ) <> 'acknowledged'
    or (
      select count(*) from public.incident_events
      where incident_id = incident_acknowledged
        and event_type = 'escalated'
    ) <> 1
  then
    raise exception 'Acknowledgement did not stop subsequent escalation';
  end if;
end;
$next_level_tests$;$$, 'Assertion group: next_level_tests');

reset role;
select extensions.lives_ok($$do $authorization_tests$
begin
  if has_function_privilege(
    'anon',
    'public.process_escalations()',
    'EXECUTE'
  ) or has_function_privilege(
    'authenticated',
    'public.process_escalations()',
    'EXECUTE'
  ) or has_function_privilege(
    'authenticated',
    'public.process_escalations_at(timestamptz)',
    'EXECUTE'
  ) then
    raise exception 'An untrusted database role can execute the escalation processor';
  end if;

  if not has_function_privilege(
    'service_role',
    'public.process_escalations()',
    'EXECUTE'
  ) then
    raise exception 'The service role cannot execute the escalation processor';
  end if;
end;
$authorization_tests$;$$, 'Assertion group: authorization_tests');

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  current_setting('campuscare.escalation.reporter'),
  true
);
select set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub', current_setting('campuscare.escalation.reporter'),
    'role', 'authenticated'
  )::text,
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select extensions.lives_ok($$do $unauthorized_execution_test$
declare
  rejected boolean := false;
begin
  begin
    perform public.process_escalations();
  exception when insufficient_privilege then
    rejected := true;
  end;

  if not rejected then
    raise exception 'An authenticated patient executed the escalation processor';
  end if;
end;
$unauthorized_execution_test$;$$, 'Assertion group: unauthorized_execution_test');

select * from extensions.finish();
rollback;

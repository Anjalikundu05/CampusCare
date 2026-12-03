drop table if exists public.test;

insert into public.escalation_rules (
  incident_type,
  level,
  ack_timeout_seconds,
  escalate_to_role
)
values
  (null, 1, 120, 'responder'),
  (null, 2, 120, 'admin')
on conflict (level) where incident_type is null
do update set
  ack_timeout_seconds = excluded.ack_timeout_seconds,
  escalate_to_role = excluded.escalate_to_role;

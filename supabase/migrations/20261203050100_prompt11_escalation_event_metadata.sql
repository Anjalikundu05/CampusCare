create or replace function public.add_escalation_assignment_metadata()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.event_type = 'escalated'
    and new.meta ? 'previous_assignee_id'
    and new.meta ? 'new_assignee_id'
  then
    new.meta := new.meta || jsonb_build_object(
      'from', new.meta -> 'previous_assignee_id',
      'to', new.meta -> 'new_assignee_id'
    );
  end if;

  return new;
end;
$$;

revoke all on function public.add_escalation_assignment_metadata()
  from public, anon, authenticated, service_role;

create trigger incident_events_add_escalation_assignment_metadata
  before insert on public.incident_events
  for each row execute function public.add_escalation_assignment_metadata();

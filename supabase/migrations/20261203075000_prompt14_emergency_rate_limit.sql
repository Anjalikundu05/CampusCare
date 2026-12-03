create or replace function public.enforce_patient_incident_submission_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_patient_id uuid := auth.uid();
begin
  if v_patient_id is not null
    and coalesce(new.is_simulated, false) = false
    and new.reporter_id = v_patient_id
    and exists (
      select 1
      from public.incidents as recent
      where recent.reporter_id = v_patient_id
        and recent.reported_at >= clock_timestamp() - interval '30 seconds'
        and recent.id <> new.id
    )
  then
    raise exception using
      message = 'Emergency submissions are limited to one report every 30 seconds',
      errcode = 'P0001';
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_patient_incident_submission_rate_limit() from public, anon;
grant execute on function public.enforce_patient_incident_submission_rate_limit() to authenticated;

drop trigger if exists incidents_patient_submission_rate_limit on public.incidents;
create trigger incidents_patient_submission_rate_limit
  before insert on public.incidents
  for each row
  execute function public.enforce_patient_incident_submission_rate_limit();

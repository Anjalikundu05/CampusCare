create or replace function public.get_patient_dashboard_queue()
returns table (
  entry_id uuid,
  token_number integer,
  status public.queue_status,
  queue_date date,
  department text,
  room_location text,
  officer_display_name text,
  queue_position integer,
  estimated_wait_minutes integer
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
    raise exception 'Authentication required';
  end if;

  if not exists (
    select 1
    from public.profiles as profile
    where profile.id = v_patient_id
      and profile.role = 'patient'
  ) then
    raise exception 'Patient role required';
  end if;

  return query
  with active_entry as (
    select
      queue_entry.id,
      queue_entry.officer_id,
      queue_entry.queue_date,
      queue_entry.token_number,
      queue_entry.status
    from public.opd_queue_entries as queue_entry
    where queue_entry.patient_id = v_patient_id
      and queue_entry.queue_date = (timezone('Asia/Kolkata', now()))::date
      and queue_entry.status in ('waiting', 'called', 'in_consult')
    order by queue_entry.token_number
    limit 1
  )
  select
    active.id,
    active.token_number,
    active.status,
    active.queue_date,
    department.name,
    officer.room_label,
    officer_profile.full_name,
    case
      when active.status = 'waiting' then (
        select count(*)::integer
        from public.opd_queue_entries as ahead
        where ahead.officer_id = active.officer_id
          and ahead.queue_date = active.queue_date
          and ahead.status = 'waiting'
          and ahead.token_number <= active.token_number
      )
      else 0
    end,
    case
      when active.status = 'waiting' and history.average_service_minutes is not null
        then round(
          greatest(
            (
              select count(*)::numeric - 1
              from public.opd_queue_entries as ahead
              where ahead.officer_id = active.officer_id
                and ahead.queue_date = active.queue_date
                and ahead.status = 'waiting'
                and ahead.token_number <= active.token_number
            ),
            0
          ) * history.average_service_minutes
        )::integer
      else null
    end
  from active_entry as active
  join public.officer_profiles as officer
    on officer.id = active.officer_id
  join public.departments as department
    on department.id = officer.department_id
  join public.profiles as officer_profile
    on officer_profile.id = officer.profile_id
  left join lateral (
    select avg(
      extract(epoch from (completed.completed_at - completed.called_at)) / 60
    ) as average_service_minutes
    from public.opd_queue_entries as completed
    where completed.officer_id = active.officer_id
      and completed.queue_date >= (timezone('Asia/Kolkata', now()))::date - 30
      and completed.status = 'done'
      and completed.called_at is not null
      and completed.completed_at > completed.called_at
  ) as history on true;
end;
$$;

revoke all on function public.get_patient_dashboard_queue()
  from public, anon, authenticated, service_role;
grant execute on function public.get_patient_dashboard_queue()
  to authenticated;

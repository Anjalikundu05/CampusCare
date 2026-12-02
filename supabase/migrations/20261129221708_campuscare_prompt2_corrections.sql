alter table public.profiles
  alter column email drop not null;

alter table public.profiles
  drop constraint if exists profiles_email_not_blank;

alter table public.profiles
  add constraint profiles_email_valid
  check (
    email is null
    or (
      length(btrim(email)) > 0
      and length(email) <= 320
    )
  );

update public.profiles
set email = null
where email is not null
  and btrim(email) = '';

create unique index if not exists profiles_email_unique_idx
  on public.profiles (lower(btrim(email)))
  where email is not null;

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  insert into public.profiles (
    id,
    full_name,
    email,
    phone,
    role
  )
  values (
    new.id,
    coalesce(nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''), 'CampusCare User'),
    nullif(btrim(new.email), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'phone'), ''),
    'patient'
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

with ranked_general_rules as (
  select
    id,
    row_number() over (
      partition by level
      order by id
    ) as duplicate_number
  from public.escalation_rules
  where incident_type is null
)
delete from public.escalation_rules as rule
using ranked_general_rules ranked
where rule.id = ranked.id
  and ranked.duplicate_number > 1;

create unique index if not exists escalation_rules_general_level_unique_idx
  on public.escalation_rules (level)
  where incident_type is null;

alter table public.profiles
  alter column created_at set default now();

alter table public.appointments
  alter column created_at set default now();

alter table public.incidents
  alter column reported_at set default now();

alter table public.incident_events
  alter column created_at set default now();

alter table public.notifications
  alter column created_at set default now();

alter table public.audit_logs
  alter column created_at set default now();

create or replace function public.next_token(p_officer_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_queue_date date := (timezone('Asia/Kolkata', now()))::date;
  v_next_token integer;
  v_caller_id uuid := auth.uid();
  v_caller_role public.user_role;
  v_caller_department text;
  v_is_service_role boolean :=
    coalesce(current_setting('request.jwt.claim.role', true), '') = 'service_role';
begin
  if p_officer_id is null then
    raise exception 'Officer is required';
  end if;

  if not exists (
    select 1
    from public.officer_profiles
    where id = p_officer_id
  ) then
    raise exception 'Officer not found';
  end if;

  if not v_is_service_role then
    if v_caller_id is null then
      raise exception 'Authentication required';
    end if;

    select role, department_or_hostel
    into v_caller_role, v_caller_department
    from public.profiles
    where id = v_caller_id;

    if not found then
      raise exception 'Caller profile not found';
    end if;

    if v_caller_role = 'admin' then
      null;
    elsif v_caller_role = 'medical_officer' then
      if not exists (
        select 1
        from public.officer_profiles
        where id = p_officer_id
          and profile_id = v_caller_id
      ) then
        raise exception 'Officer outside caller scope';
      end if;
    elsif v_caller_role = 'opd_desk' then
      if v_caller_department is null
        or not exists (
          select 1
          from public.officer_profiles officer
          join public.departments department
            on department.id = officer.department_id
          where officer.id = p_officer_id
            and lower(btrim(department.name)) =
                lower(btrim(v_caller_department))
        ) then
        raise exception 'Officer outside caller scope';
      end if;
    else
      raise exception 'Caller role is not authorized to allocate tokens';
    end if;
  end if;

  insert into public.opd_token_counters as token_counter (
    officer_id,
    queue_date,
    last_token
  )
  select
    p_officer_id,
    v_queue_date,
    coalesce(max(token_number), 0) + 1
  from public.opd_queue_entries
  where officer_id = p_officer_id
    and queue_date = v_queue_date
  on conflict (officer_id, queue_date)
  do update
  set last_token = greatest(token_counter.last_token + 1, excluded.last_token)
  returning last_token into v_next_token;

  return v_next_token;
end;
$$;

revoke all on function public.next_token(uuid) from public, anon, authenticated, service_role;
grant execute on function public.next_token(uuid) to authenticated, service_role;

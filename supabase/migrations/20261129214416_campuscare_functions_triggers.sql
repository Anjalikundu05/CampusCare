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
    coalesce(new.email, ''),
    nullif(btrim(new.raw_user_meta_data ->> 'phone'), ''),
    'patient'
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

create or replace function public.book_appointment(
  p_slot_id uuid,
  p_reason_category text,
  p_note text default null
)
returns public.appointments
language plpgsql
security definer
set search_path = public
as $$
declare
  v_patient_id uuid;
  v_slot public.availability_slots%rowtype;
  v_appointment public.appointments%rowtype;
begin
  v_patient_id := auth.uid();
  if v_patient_id is null then
    raise exception 'Authentication required';
  end if;

  if p_slot_id is null then
    raise exception 'Slot is required';
  end if;

  if p_reason_category is null or length(btrim(p_reason_category)) = 0 then
    raise exception 'Reason category is required';
  end if;

  if p_note is not null and length(p_note) > 200 then
    raise exception 'Note must be 200 characters or fewer';
  end if;

  select *
  into v_slot
  from public.availability_slots
  where id = p_slot_id
  for update;

  if not found then
    raise exception 'Slot not found';
  end if;

  if v_slot.is_booked then
    raise exception 'Slot is already booked';
  end if;

  update public.availability_slots
  set is_booked = true
  where id = v_slot.id;

  insert into public.appointments (
    patient_id,
    officer_id,
    slot_id,
    reason_category,
    note,
    status
  )
  values (
    v_patient_id,
    v_slot.officer_id,
    v_slot.id,
    btrim(p_reason_category),
    p_note,
    'booked'
  )
  returning * into v_appointment;

  return v_appointment;
end;
$$;

create or replace function public.next_token(p_officer_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_queue_date date := (timezone('Asia/Kolkata', now()))::date;
  v_next_token integer;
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

  perform pg_advisory_xact_lock(
    hashtextextended(p_officer_id::text || ':' || v_queue_date::text, 0)
  );

  select coalesce(max(token_number), 0) + 1
  into v_next_token
  from public.opd_queue_entries
  where officer_id = p_officer_id
    and queue_date = v_queue_date;

  return v_next_token;
end;
$$;

create or replace function public.handle_incident_status_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.status is distinct from new.status then
    if new.status = 'acknowledged' and new.acknowledged_at is null then
      new.acknowledged_at := timezone('utc', now());
    end if;

    if new.status = 'on_scene' and new.arrived_at is null then
      new.arrived_at := timezone('utc', now());
    end if;

    if new.status = 'resolved' and new.resolved_at is null then
      new.resolved_at := timezone('utc', now());
    end if;

    insert into public.incident_events (
      incident_id,
      actor_id,
      event_type,
      from_status,
      to_status,
      meta
    )
    values (
      new.id,
      auth.uid(),
      'status_changed',
      old.status,
      new.status,
      jsonb_build_object(
        'acknowledged_at', new.acknowledged_at,
        'arrived_at', new.arrived_at,
        'resolved_at', new.resolved_at
      )
    );
  end if;

  return new;
end;
$$;

create trigger on_incident_status_change
  before update of status on public.incidents
  for each row execute function public.handle_incident_status_change();

create or replace function public.prevent_incident_event_mutation()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  raise exception 'incident_events is append-only';
end;
$$;

create trigger prevent_incident_event_update
  before update or delete on public.incident_events
  for each row execute function public.prevent_incident_event_mutation();

revoke all on function public.book_appointment(uuid, text, text) from public;
grant execute on function public.book_appointment(uuid, text, text) to authenticated;

revoke all on function public.next_token(uuid) from public;
grant execute on function public.next_token(uuid) to authenticated, service_role;

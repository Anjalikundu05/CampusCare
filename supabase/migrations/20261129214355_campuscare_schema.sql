create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text not null,
  phone text,
  role public.user_role not null default 'patient',
  college_id text,
  department_or_hostel text,
  created_at timestamptz not null default timezone('utc', now()),
  constraint profiles_full_name_not_blank check (length(btrim(full_name)) > 0),
  constraint profiles_email_not_blank check (length(btrim(email)) > 0)
);

create table public.departments (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  active boolean not null default true,
  constraint departments_name_unique unique (name),
  constraint departments_name_not_blank check (length(btrim(name)) > 0)
);

create table public.officer_profiles (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles(id) on delete cascade,
  department_id uuid not null references public.departments(id),
  designation text not null,
  room_label text,
  constraint officer_profiles_designation_not_blank check (length(btrim(designation)) > 0)
);

create table public.availability_slots (
  id uuid primary key default gen_random_uuid(),
  officer_id uuid not null references public.officer_profiles(id) on delete cascade,
  slot_start timestamptz not null,
  slot_end timestamptz not null,
  is_booked boolean not null default false,
  constraint availability_slots_unique_officer_start unique (officer_id, slot_start),
  constraint availability_slots_valid_time check (slot_end > slot_start)
);

create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.profiles(id) on delete restrict,
  officer_id uuid not null references public.officer_profiles(id) on delete restrict,
  slot_id uuid not null unique references public.availability_slots(id) on delete restrict,
  reason_category text not null,
  note text,
  status public.appointment_status not null default 'booked',
  created_at timestamptz not null default timezone('utc', now()),
  constraint appointments_reason_not_blank check (length(btrim(reason_category)) > 0),
  constraint appointments_note_max_length check (note is null or length(note) <= 200)
);

create table public.opd_queue_entries (
  id uuid primary key default gen_random_uuid(),
  appointment_id uuid unique references public.appointments(id) on delete set null,
  patient_id uuid not null references public.profiles(id) on delete restrict,
  officer_id uuid not null references public.officer_profiles(id) on delete restrict,
  queue_date date not null,
  token_number integer not null,
  status public.queue_status not null default 'waiting',
  checked_in_at timestamptz,
  called_at timestamptz,
  completed_at timestamptz,
  constraint opd_queue_entries_unique_token unique (officer_id, queue_date, token_number),
  constraint opd_queue_entries_positive_token check (token_number > 0)
);

create table public.campus_locations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  zone text not null,
  latitude double precision,
  longitude double precision,
  constraint campus_locations_name_unique unique (name),
  constraint campus_locations_name_not_blank check (length(btrim(name)) > 0),
  constraint campus_locations_zone_not_blank check (length(btrim(zone)) > 0),
  constraint campus_locations_valid_latitude check (latitude is null or (latitude >= -90 and latitude <= 90)),
  constraint campus_locations_valid_longitude check (longitude is null or (longitude >= -180 and longitude <= 180))
);

create table public.responder_duty (
  id uuid primary key default gen_random_uuid(),
  responder_id uuid not null references public.profiles(id) on delete cascade,
  shift_start timestamptz not null,
  shift_end timestamptz not null,
  priority_order integer not null,
  constraint responder_duty_valid_shift check (shift_end > shift_start),
  constraint responder_duty_priority_positive check (priority_order > 0)
);

create table public.incidents (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete restrict,
  type public.incident_type not null,
  location_id uuid not null references public.campus_locations(id) on delete restrict,
  location_note text,
  latitude double precision,
  longitude double precision,
  short_note text,
  status public.incident_status not null default 'reported',
  assigned_to uuid references public.profiles(id) on delete set null,
  reported_at timestamptz not null default timezone('utc', now()),
  acknowledged_at timestamptz,
  arrived_at timestamptz,
  resolved_at timestamptz,
  escalation_level integer not null default 0,
  constraint incidents_valid_latitude check (latitude is null or (latitude >= -90 and latitude <= 90)),
  constraint incidents_valid_longitude check (longitude is null or (longitude >= -180 and longitude <= 180)),
  constraint incidents_location_note_max_length check (location_note is null or length(location_note) <= 200),
  constraint incidents_short_note_max_length check (short_note is null or length(short_note) <= 200),
  constraint incidents_escalation_nonnegative check (escalation_level >= 0)
);

create table public.incident_events (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null references public.incidents(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  event_type text not null,
  from_status public.incident_status,
  to_status public.incident_status,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  constraint incident_events_event_type_not_blank check (length(btrim(event_type)) > 0)
);

create table public.escalation_rules (
  id uuid primary key default gen_random_uuid(),
  incident_type public.incident_type,
  level integer not null,
  ack_timeout_seconds integer not null,
  escalate_to_role public.user_role not null,
  constraint escalation_rules_unique_type_level unique (incident_type, level),
  constraint escalation_rules_level_positive check (level > 0),
  constraint escalation_rules_timeout_positive check (ack_timeout_seconds > 0)
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  type public.notification_type not null,
  title text not null,
  body text not null,
  link text,
  read_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  constraint notifications_title_not_blank check (length(btrim(title)) > 0),
  constraint notifications_body_not_blank check (length(btrim(body)) > 0)
);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  entity text not null,
  entity_id uuid,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  constraint audit_logs_action_not_blank check (length(btrim(action)) > 0),
  constraint audit_logs_entity_not_blank check (length(btrim(entity)) > 0)
);

create index officer_profiles_department_id_idx on public.officer_profiles(department_id);
create index availability_slots_officer_id_idx on public.availability_slots(officer_id);
create index appointments_patient_id_idx on public.appointments(patient_id);
create index appointments_officer_id_idx on public.appointments(officer_id);
create index opd_queue_entries_appointment_id_idx on public.opd_queue_entries(appointment_id);
create index opd_queue_entries_patient_id_idx on public.opd_queue_entries(patient_id);
create index opd_queue_entries_officer_queue_idx on public.opd_queue_entries(officer_id, queue_date);
create index responder_duty_responder_id_idx on public.responder_duty(responder_id);
create index responder_duty_shift_idx on public.responder_duty(responder_id, shift_start, shift_end);
create index incidents_reporter_id_idx on public.incidents(reporter_id);
create index incidents_location_id_idx on public.incidents(location_id);
create index incidents_assigned_to_idx on public.incidents(assigned_to);
create index incidents_status_reported_idx on public.incidents(status, reported_at);
create index incident_events_incident_id_idx on public.incident_events(incident_id);
create index incident_events_actor_id_idx on public.incident_events(actor_id);
create index escalation_rules_incident_type_idx on public.escalation_rules(incident_type);
create index notifications_user_id_created_idx on public.notifications(user_id, created_at desc);
create index notifications_user_unread_idx on public.notifications(user_id) where read_at is null;
create index audit_logs_actor_id_idx on public.audit_logs(actor_id);
create index audit_logs_entity_idx on public.audit_logs(entity, entity_id);

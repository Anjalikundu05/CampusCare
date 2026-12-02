insert into public.departments (name, active)
values
  ('General Medicine', true),
  ('Dental', true),
  ('Physiotherapy', true),
  ('Campus Wellness', true)
on conflict (name) do update set active = excluded.active;

insert into public.campus_locations (name, zone, latitude, longitude)
values
  ('Hostel Block A', 'North Campus', 28.613900, 77.209000),
  ('Main Library', 'Central Campus', 28.614300, 77.209400),
  ('Sports Complex', 'East Campus', 28.613200, 77.210100),
  ('Academic Block 2', 'Central Campus', 28.614600, 77.208700)
on conflict (name) do update
set
  zone = excluded.zone,
  latitude = excluded.latitude,
  longitude = excluded.longitude;

alter table public.profiles enable row level security;
alter table public.departments enable row level security;
alter table public.officer_profiles enable row level security;
alter table public.availability_slots enable row level security;
alter table public.appointments enable row level security;
alter table public.opd_queue_entries enable row level security;
alter table public.campus_locations enable row level security;
alter table public.responder_duty enable row level security;
alter table public.incidents enable row level security;
alter table public.incident_events enable row level security;
alter table public.escalation_rules enable row level security;
alter table public.notifications enable row level security;
alter table public.audit_logs enable row level security;

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'incidents'
  ) then
    alter publication supabase_realtime add table public.incidents;
  end if;

  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'incident_events'
  ) then
    alter publication supabase_realtime add table public.incident_events;
  end if;

  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'opd_queue_entries'
  ) then
    alter publication supabase_realtime add table public.opd_queue_entries;
  end if;

  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end;
$$;

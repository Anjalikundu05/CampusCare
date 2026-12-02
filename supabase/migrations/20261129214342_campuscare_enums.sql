create type public.user_role as enum (
  'patient',
  'medical_officer',
  'opd_desk',
  'responder',
  'admin'
);

create type public.appointment_status as enum (
  'booked',
  'checked_in',
  'completed',
  'cancelled',
  'no_show'
);

create type public.queue_status as enum (
  'waiting',
  'called',
  'in_consult',
  'done',
  'skipped'
);

create type public.incident_type as enum (
  'medical',
  'injury',
  'fire_related',
  'other'
);

create type public.incident_status as enum (
  'reported',
  'acknowledged',
  'en_route',
  'on_scene',
  'resolved',
  'escalated',
  'cancelled'
);

create type public.notification_type as enum (
  'appointment_booked',
  'appointment_cancelled',
  'queue_called',
  'queue_status_changed',
  'incident_reported',
  'incident_acknowledged',
  'incident_escalated',
  'incident_resolved',
  'system_alert'
);

alter type public.notification_type
  add value if not exists 'appointment_rescheduled';
alter type public.notification_type
  add value if not exists 'appointment_reminder';
alter type public.notification_type
  add value if not exists 'queue_near';

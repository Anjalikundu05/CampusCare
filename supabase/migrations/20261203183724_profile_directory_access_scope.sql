create or replace view public.profile_directory as
select
  patient.id,
  patient.full_name,
  patient.college_id,
  patient.department_or_hostel
from public.profiles as patient
where patient.role = 'patient'
  and auth.uid() is not null
  and (
    (
      public.current_role() = 'medical_officer'
      and (
        exists (
          select 1
          from public.appointments as appointment
          join public.officer_profiles as officer
            on officer.id = appointment.officer_id
          join public.availability_slots as slot
            on slot.id = appointment.slot_id
          where appointment.patient_id = patient.id
            and officer.profile_id = auth.uid()
            and (timezone('Asia/Kolkata', slot.slot_start))::date >=
                (timezone('Asia/Kolkata', now()))::date
        )
        or exists (
          select 1
          from public.opd_queue_entries as queue_entry
          join public.officer_profiles as officer
            on officer.id = queue_entry.officer_id
          where queue_entry.patient_id = patient.id
            and officer.profile_id = auth.uid()
            and queue_entry.queue_date =
                (timezone('Asia/Kolkata', now()))::date
        )
      )
    )
    or (
      public.current_role() = 'opd_desk'
      and (
        exists (
          select 1
          from public.appointments as appointment
          join public.availability_slots as slot
            on slot.id = appointment.slot_id
          where appointment.patient_id = patient.id
            and (timezone('Asia/Kolkata', slot.slot_start))::date =
                (timezone('Asia/Kolkata', now()))::date
        )
        or exists (
          select 1
          from public.opd_queue_entries as queue_entry
          where queue_entry.patient_id = patient.id
            and queue_entry.queue_date =
                (timezone('Asia/Kolkata', now()))::date
        )
      )
    )
    or (
      public.current_role() = 'responder'
      and exists (
        select 1
        from public.incidents as incident
        where incident.reporter_id = patient.id
          and incident.assigned_to = auth.uid()
          and incident.status in (
            'reported',
            'acknowledged',
            'en_route',
            'on_scene',
            'escalated'
          )
      )
    )
  );

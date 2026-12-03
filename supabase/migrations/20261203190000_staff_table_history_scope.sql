begin;

drop policy if exists appointments_officer_read_own on public.appointments;
create policy appointments_officer_read_own
  on public.appointments for select to authenticated
  using (
    exists (
      select 1
      from public.officer_profiles as officer
      join public.availability_slots as slot
        on slot.id = appointments.slot_id
      where officer.id = appointments.officer_id
        and officer.profile_id = auth.uid()
        and (timezone('Asia/Kolkata', slot.slot_start))::date >=
            (timezone('Asia/Kolkata', now()))::date
    )
  );

drop policy if exists opd_queue_entries_officer_read_own
  on public.opd_queue_entries;
create policy opd_queue_entries_officer_read_own
  on public.opd_queue_entries for select to authenticated
  using (
    queue_date = (timezone('Asia/Kolkata', now()))::date
    and exists (
      select 1
      from public.officer_profiles as officer
      where officer.id = opd_queue_entries.officer_id
        and officer.profile_id = auth.uid()
    )
  );

drop policy if exists opd_queue_entries_desk_all
  on public.opd_queue_entries;
create policy opd_queue_entries_desk_all
  on public.opd_queue_entries for all to authenticated
  using (
    public.current_role() = 'opd_desk'
    and queue_date = (timezone('Asia/Kolkata', now()))::date
  )
  with check (
    public.current_role() = 'opd_desk'
    and queue_date = (timezone('Asia/Kolkata', now()))::date
  );

commit;

# CampusCare row-level security

The migration `20261130000700_campuscare_rls_policies.sql` enables row-level
security on every base table in the `public` schema. The grants decide which
operations a database role may attempt; each policy then limits which rows that
role can access. The `service_role` is trusted server-side only and must never
be exposed to a browser.

## Verified hosted coverage

The hosted project was checked read-only on 2026-12-03: all 15 public base
tables have RLS enabled, the catalog reports 34 public policies, and there are
no RLS-disabled public tables. `opd_token_counters` intentionally has no
client-facing policy or table grant; trusted database functions handle its
access. The earlier unprotected `public.test` table has been removed. See the
[database audit](./database-audit.md) for the complete migration and cron
snapshot.

## Role helper and profile protection

`public.current_role()` looks up the signed-in user's role in `profiles` using
`auth.uid()`. It is `STABLE` and `SECURITY DEFINER`, so policies can safely ask
for a role without recursively invoking the `profiles` policies. Its
`search_path` is fixed and only authenticated users and the service role can
execute it.

| Policy / safeguard | Plain-English explanation |
| --- | --- |
| `profiles_read_own_or_admin` | A user can read their own profile. An admin can read every profile. Other staff do not get unrestricted profile rows. |
| `profiles_update_own_or_admin` | A user can update their own profile and an admin can update any profile. The `profiles_prevent_self_role_change` trigger rejects a user's attempt to change their own role; an admin or trusted service-role operation can change it. |
| `profile_directory` view | Medical officers see the four directory fields for patients with appointments dated today or later, or queue entries dated today, linked to their officer profile. The OPD desk sees today's appointment and queue patients, including same-day completed queue entries. Responders see those fields only for currently assigned, active incidents. The view omits email and phone; it does not grant staff direct access to other patients' full profile rows. |

The fields exposed by `profile_directory` are the patient's ID, name, college
ID, and department/hostel. It is a view, not a table. The migration grants
`SELECT` to authenticated users and revokes it from `PUBLIC` and `anon`.
Privileged owner and `service_role` grants can vary by Supabase project's
default privileges and must be confirmed from that project's catalog.

Both views use PostgreSQL's default security-definer behavior (`reloptions` is
empty, so `security_invoker` is not enabled). Their queries therefore execute
with the view owner's table privileges rather than relying on base-table RLS.
`profile_directory` independently scopes rows by `current_role()`, `auth.uid()`,
and role-specific appointment, queue, or incident conditions. The view keeps
the four-column projection; it does not grant staff broader access to profile
columns or base tables. `queue_board` is intentionally public, but selects
only today's token number, status, and room. Neither view grants clients write
access.

Officer appointment table reads are limited to slots dated today or later in
Asia/Kolkata. Officer queue reads and OPD desk queue reads are limited to
today's queue date. These base-table policies return all same-day queue
statuses, including completed entries required by desk operations. On a
historical officer schedule week, availability slots remain visible, including
their booked/reserved state, but appointment rows and patient details are not
returned.

## Reference data and appointment scheduling

| Policy | Plain-English explanation |
| --- | --- |
| `departments_read_authenticated` | Any signed-in user can read department names and their active state. |
| `departments_admin_all` | Only an admin can add, change, or remove department rows. |
| `campus_locations_read_authenticated` | Any signed-in user can read campus location names, zones, and coordinates. |
| `campus_locations_admin_all` | Only an admin can add, change, or remove campus locations. |
| `officer_profiles_read_authenticated` | Any signed-in user can read the officer directory, including departments, designations, and room labels. |
| `officer_profiles_admin_all` | Only an admin can create, change, or remove officer profiles. |
| `availability_slots_read_authenticated` | Any signed-in user can see medical-officer availability. |
| `availability_slots_officer_write_own` | A medical officer can create, change, or remove availability slots only when the slot belongs to their own officer profile. |
| `availability_slots_admin_all` | An admin can manage all availability slots. |
| `appointments_patient_read_own` | A patient can read only appointments whose `patient_id` is their own user ID. |
| `appointments_officer_read_own` | A medical officer can read appointments assigned to their own officer profile only when the slot date is today or later in Asia/Kolkata. |
| `appointments_desk_read_today` | The OPD desk can read appointments whose availability slot falls on today's date in the campus timezone (Asia/Kolkata). |
| `appointments_patient_create_own` | A patient may create only their own booked appointment. The insert guard applies the same allowed reason categories and short non-clinical note choices as `book_appointment()` and requires a reserved slot for that officer. `book_appointment()` remains the normal path and atomically reserves the slot. |
| `appointments_patient_cancel_own` | A patient may change their own booked or checked-in appointment to `cancelled`; they cannot use that update path to change its owner or other appointment details. |
| `appointments_admin_all` | An admin can read and manage all appointment rows. |

## OPD queue

| Policy | Plain-English explanation |
| --- | --- |
| `opd_queue_entries_patient_read_own` | A patient can see only their own queue entries. |
| `opd_queue_entries_officer_read_own` | A medical officer can see entries assigned to their own officer profile for today's campus queue date, with no status restriction. |
| `opd_queue_entries_desk_all` | The OPD desk can read and manage entries for today's campus queue date across officers, including completed entries. Direct inserts and updates must also remain on today's queue date. |
| `opd_queue_entries_admin_all` | An admin can read and manage all queue entries. |
| `queue_board` view | Anonymous and authenticated visitors can read today's token number, status, and officer room for the waiting-room TV. It deliberately contains no patient ID, name, or other identifying field; the base queue table remains unavailable to anonymous users. |

`get_patient_dashboard_queue()` derives the patient from `auth.uid()`, rejects
non-patient callers, and returns at most that patient's active queue entry for
the current campus date. Queue position is counted within the assigned officer's
queue. Estimated wait uses that officer's average completed service duration
(`called_at` to `completed_at`) from the preceding 30 days; it returns `NULL`
when no completed timing history exists instead of substituting a made-up
duration. The function does not accept a patient ID from the client.

## Emergency coordination

| Policy | Plain-English explanation |
| --- | --- |
| `incidents_patient_read_own` | A patient can read incidents they reported. |
| Patient reporting RPC | Authenticated clients have no direct `INSERT` privilege or patient insert policy on `incidents`. Patient reports must use `report_patient_incident()`, which derives the reporter from `auth.uid()`, serializes submissions, enforces the three-open-incident limit, routes to an on-duty responder or authorized admin, and creates the assignee notification in one database transaction. |
| `incidents_assigned_responder_read` | A responder can read only incidents assigned to their own user ID. |
| `incidents_assigned_responder_update` | A responder can update an incident only while it is assigned to them, and the updated row must remain assigned to them. The `incidents_guard_responder_update` trigger further limits a responder to changing the status field. |
| `incidents_admin_all` | An admin can read every incident and is allowed to update incident status regardless of reporter or assignment. |
| `incident_events_read_parent` | A user can read an incident's event history only if the `incidents` policies let them read that parent incident. No authenticated client has insert, update, or delete privileges on event rows; the status-change trigger writes events on the server side. |

`get_patient_incident_summary(uuid)` is a security-definer read RPC that returns
only the authenticated patient's own incident. It reveals a responder's first
name only when the assignee's profile is a responder. The patient status page
subscribes to the incident and event tables through the existing Realtime
publication and reloads this authorized summary after changes.

The responder console migration adds `get_responder_incidents(boolean, uuid)`,
which derives the responder from `auth.uid()` and returns only incidents
currently assigned to that responder. Reporter name and phone are returned
only by this restricted projection; the profile directory continues to omit
phone numbers. The responder detail page reads event rows through the existing
parent-incident RLS policy.

Responder actions call `update_responder_incident_status(uuid, text, text,
text)`. The function verifies the responder role and current assignment, locks
the incident row, and permits only the next valid transition. Resolution
requires one supported outcome category; an optional short non-clinical note is
stored with the resolution and copied into the existing status-change event
metadata. Direct responder table updates are also checked by the incident
update trigger and cannot bypass transition rules.

## Duty, escalation, notifications, and audit

| Policy | Plain-English explanation |
| --- | --- |
| `responder_duty_responder_read_own` | A responder can read only duty shifts where `responder_id` is their own user ID. |
| `responder_duty_admin_all` | An admin can create, read, change, and remove any responder duty row. |
| `get_responder_duty_status()` | Returns only the authenticated responder's current duty state and the database clock used for that calculation. |
| `set_responder_duty(boolean, timestamptz)` | A responder can start a shift with an explicit future end time or end their active shifts. Ending duty and reassigning unacknowledged incidents run in one transaction. |
| `escalation_rules_responder_read` | Responders can read the shared escalation rules. These rules have no responder-specific owner column, so “own” means the rules applicable to the responder role rather than rows assigned to one responder. |
| `escalation_rules_admin_all` | An admin can create, read, change, and remove escalation rules. |
| `save_escalation_rules(incident_type, jsonb)` | An authenticated administrator can atomically save one complete rule group. The database enforces supported target roles, 30–900 second timeouts, and contiguous levels. |
| `process_escalations()` | The service role and trusted PostgreSQL scheduler can process overdue, unacknowledged incidents. Authenticated client roles cannot execute the processor. |
| `notifications_read_own` | A signed-in user can read only notifications addressed to their own user ID. |
| `notifications_update_own` | A user can update only their own notification rows. Column grants limit that update to `read_at`, so notification contents and ownership cannot be rewritten by the user. |
| `audit_logs_admin_read` | An admin can read audit logs. Authenticated users cannot insert, change, or delete audit rows; trusted server-side code using the service role writes them. |

## Internal token counter

`opd_token_counters` has RLS enabled but no client policies or authenticated
table grants. The `next_token()` security-definer function and trusted
server-side code handle counter access; clients cannot read or edit its rows
directly.

## Responder console migration

`20261202045254_responder_console.sql` adds the resolution category and
non-clinical note, secure responder read/action functions, and atomic duty
management. Starting or ending duty and patient incident assignment share a
transaction-scoped advisory lock so an incident report cannot race an
off-duty reassignment. Unacknowledged incidents are reassigned using the
existing `priority_order`, `shift_start`, and duty-row ordering; if no responder
is eligible, the existing earliest-created admin fallback is notified. If no
fallback exists, the transaction fails rather than committing a silent
unassigned incident. Acknowledged incidents are left untouched.

`process_escalations()` takes the same transaction-scoped assignment lock as
incident reporting and responder duty changes before locking candidate
incidents. It uses the incident report time for level one and the most recent
escalation event time for later levels, then atomically updates the assignee,
event history, and notifications. The full scheduler behavior and isolated
security test are documented in [the escalation engine guide](./escalation-engine.md).

The migration renames the original patient reporting function and wraps it
with the shared assignment lock; the original report validation, idempotency,
and notification logic remains in the renamed implementation.

## RLS tests

Run the scripts against a local Supabase-compatible database after applying
migrations:

```powershell
psql -X -v ON_ERROR_STOP=1 -f supabase\tests\rls.test.sql
psql -X -v ON_ERROR_STOP=1 -f supabase\tests\rls.security.test.sql
psql -X -v ON_ERROR_STOP=1 -f supabase\tests\profile_directory_access.test.sql
psql -X -v ON_ERROR_STOP=1 -f supabase\tests\staff_history_access.test.sql
psql -X -v ON_ERROR_STOP=1 -f supabase\tests\responder_console_security.test.sql
psql -X -v ON_ERROR_STOP=1 -f supabase\tests\escalation_engine_security.test.sql
```

`rls.test.sql` creates two temporary patients and asserts Patient A can read
their own appointment and incident, but cannot read Patient B's rows.
`rls.security.test.sql` exercises role escalation, protected appointment and
notification updates, incident insert sanitization even when the role claim GUC
is changed, responder assignment scope, OPD-desk same-day scope, anonymous
queue-board columns, profile-directory filtering, RLS coverage, and the helper's
fixed search path and zero-argument identity. Both scripts run in transactions
and roll back their test fixtures. The isolated PostgreSQL harness sets
`request.jwt.claim.*` values to emulate the trusted claims Supabase Auth and
PostgREST supply; these tests verify RLS behavior under those claims, not JWT
signature validation.

`responder_console_security.test.sql` exercises responder-only RPC access,
assignment isolation, safe off-duty reassignment and notification, admin
fallback, allowed and rejected status transitions, resolution outcomes,
event-history data, and resolved-history visibility. It rolls back all
fixtures and must not be run against a hosted project.

`profile_directory_access.test.sql` verifies the fixed four-column projection
and read-only authenticated grant, officer appointment/queue date boundaries,
desk same-day access including completed queue entries, responder assignment
and active-status boundaries, patient/admin profile behavior, and the separate
responder history RPC. It runs in a transaction and rolls back all fixtures.

`staff_history_access.test.sql` verifies direct appointment and queue table
reads for officers, same-day desk queue reads including completed entries,
the desk's existing same-day appointment query, and preserved admin and patient
history access. It runs in a transaction and rolls back all fixtures.

## Staff table policy migration rollback

Migration `20261203190000_staff_table_history_scope.sql` only replaces the
officer appointment, officer queue, and OPD desk queue policies. To restore
their previous definitions locally, execute this SQL, then mark the migration
reverted in local migration history:

```sql
begin;

drop policy if exists appointments_officer_read_own on public.appointments;
create policy appointments_officer_read_own
  on public.appointments for select to authenticated
  using (
    exists (
      select 1
      from public.officer_profiles as officer
      where officer.id = appointments.officer_id
        and officer.profile_id = auth.uid()
    )
  );

drop policy if exists opd_queue_entries_officer_read_own
  on public.opd_queue_entries;
create policy opd_queue_entries_officer_read_own
  on public.opd_queue_entries for select to authenticated
  using (
    exists (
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
  using (public.current_role() = 'opd_desk')
  with check (public.current_role() = 'opd_desk');

commit;
```

For the local database only:

```powershell
npm exec -- supabase migration repair --status reverted 20261203190000
```

## Profile-directory migration rollback

Migration `20261203183724_profile_directory_access_scope.sql` only replaces the
view query; it does not change ownership, grants, policies, functions, or
triggers. To restore the previous view definition locally, execute the
following restoration SQL, then mark the migration reverted in the local
migration history before applying it again:

```sql
begin;

create or replace view public.profile_directory as
select
  patient.id,
  patient.full_name,
  patient.college_id,
  patient.department_or_hostel
from public.profiles as patient
where patient.role = 'patient'
  and auth.uid() is not null
  and public.current_role() in ('medical_officer', 'opd_desk', 'responder')
  and (
    exists (
      select 1
      from public.appointments as appointment
      join public.officer_profiles as officer
        on officer.id = appointment.officer_id
      where appointment.patient_id = patient.id
        and officer.profile_id = auth.uid()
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
    or exists (
      select 1
      from public.opd_queue_entries as queue_entry
      join public.officer_profiles as officer
        on officer.id = queue_entry.officer_id
      where queue_entry.patient_id = patient.id
        and officer.profile_id = auth.uid()
    )
    or exists (
      select 1
      from public.incidents as incident
      where incident.reporter_id = patient.id
        and incident.assigned_to = auth.uid()
    )
  );

commit;
```

For the local database only, reconcile migration tracking with
`supabase migration repair --status reverted 20261203183724`; do not run that
command against a linked or hosted project.

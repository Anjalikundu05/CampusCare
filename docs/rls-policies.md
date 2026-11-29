# CampusCare row-level security

The migration `20261130000700_campuscare_rls_policies.sql` enables row-level
security on every base table in the `public` schema. The grants decide which
operations a database role may attempt; each policy then limits which rows that
role can access. The `service_role` is trusted server-side only and must never
be exposed to a browser.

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
| `profile_directory` view | Medical officers see basic fields for patients with appointments or queue entries assigned to that officer. The OPD desk sees basic fields for patients with appointments or queue entries for today. Responders see basic fields for patients who reported incidents assigned to them. The view omits email and phone; it does not grant staff direct access to other patients' full profile rows. |

The fields exposed by `profile_directory` are the patient's ID, name, college
ID, and department/hostel. It is a view, not a table, and it is only granted to
authenticated users.

Both views use PostgreSQL's default security-definer behavior (`reloptions` is
empty, so `security_invoker` is not enabled). Their queries therefore execute
with the view owner's table privileges rather than relying on base-table RLS.
`profile_directory` limits rows by `current_role()`, `auth.uid()`, and the
specific appointment, queue, or incident relationship. `queue_board` is
intentionally public, but selects only today's token number, status, and room.
Neither view grants clients write access.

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
| `appointments_officer_read_own` | A medical officer can read appointments assigned to their own officer profile. |
| `appointments_desk_read_today` | The OPD desk can read appointments whose availability slot falls on today's date in the campus timezone (Asia/Kolkata). |
| `appointments_patient_create_own` | A patient may create an appointment only for themselves. `book_appointment()` validates and atomically reserves the slot; the `appointments_guard_patient_insert` trigger also restricts any patient insert to their own new booked appointment and a matching reserved slot. |
| `appointments_patient_cancel_own` | A patient may change their own booked or checked-in appointment to `cancelled`; they cannot use that update path to change its owner or other appointment details. |
| `appointments_admin_all` | An admin can read and manage all appointment rows. |

## OPD queue

| Policy | Plain-English explanation |
| --- | --- |
| `opd_queue_entries_patient_read_own` | A patient can see only their own queue entries. |
| `opd_queue_entries_officer_read_own` | A medical officer can see queue entries assigned to their own officer profile. |
| `opd_queue_entries_desk_all` | The OPD desk can read and manage all queue entries. |
| `opd_queue_entries_admin_all` | An admin can read and manage all queue entries. |
| `queue_board` view | Anonymous and authenticated visitors can read today's token number, status, and officer room for the waiting-room TV. It deliberately contains no patient ID, name, or other identifying field; the base queue table remains unavailable to anonymous users. |

## Emergency coordination

| Policy | Plain-English explanation |
| --- | --- |
| `incidents_patient_read_own` | A patient can read incidents they reported. |
| `incidents_patient_create_own` | A patient can create an incident only with themselves as the reporter. The `incidents_guard_patient_insert` trigger forces the initial status to `reported` and clears assignment, escalation, and response timestamps so a patient cannot assign or resolve an incident at creation time. |
| `incidents_assigned_responder_read` | A responder can read only incidents assigned to their own user ID. |
| `incidents_assigned_responder_update` | A responder can update an incident only while it is assigned to them, and the updated row must remain assigned to them. The `incidents_guard_responder_update` trigger further limits a responder to changing the status field. |
| `incidents_admin_all` | An admin can read every incident and is allowed to update incident status regardless of reporter or assignment. |
| `incident_events_read_parent` | A user can read an incident's event history only if the `incidents` policies let them read that parent incident. No authenticated client has insert, update, or delete privileges on event rows; the status-change trigger writes events on the server side. |

## Duty, escalation, notifications, and audit

| Policy | Plain-English explanation |
| --- | --- |
| `responder_duty_responder_read_own` | A responder can read only duty shifts where `responder_id` is their own user ID. |
| `responder_duty_admin_all` | An admin can create, read, change, and remove any responder duty row. |
| `escalation_rules_responder_read` | Responders can read the shared escalation rules. These rules have no responder-specific owner column, so “own” means the rules applicable to the responder role rather than rows assigned to one responder. |
| `escalation_rules_admin_all` | An admin can create, read, change, and remove escalation rules. |
| `notifications_read_own` | A signed-in user can read only notifications addressed to their own user ID. |
| `notifications_update_own` | A user can update only their own notification rows. Column grants limit that update to `read_at`, so notification contents and ownership cannot be rewritten by the user. |
| `audit_logs_admin_read` | An admin can read audit logs. Authenticated users cannot insert, change, or delete audit rows; trusted server-side code using the service role writes them. |

## Internal token counter

`opd_token_counters` has RLS enabled but no client policies or authenticated
table grants. The `next_token()` security-definer function and trusted
server-side code handle counter access; clients cannot read or edit its rows
directly.

## RLS tests

Run both scripts against a local Supabase-compatible database after applying
migrations:

```powershell
psql -X -v ON_ERROR_STOP=1 -f supabase\tests\rls.test.sql
psql -X -v ON_ERROR_STOP=1 -f supabase\tests\rls.security.test.sql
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

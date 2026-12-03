# CampusCare design decisions

## Coordination, not clinical care

The product records scheduling and response-coordination information only.
Appointments use an approved reason category and a short logistics note;
incidents record their type, campus location, assignment, acknowledgement,
status, and resolution timing. Diagnoses, prescriptions, and treatment details
are not collected.

## Database-authoritative operations

Booking, queue-token assignment, incident reporting, duty changes, and
escalation can race across multiple users. These operations therefore use
Postgres functions, constraints, locks, and triggers so related state changes
commit together. The client presents the result but does not decide ownership,
the authenticated role, or authoritative status transitions.

## Layered access control

Supabase Auth identifies the user; the application reads the role from the
database-backed profile. Server-side route and action checks protect the
workflow, while RLS scopes database rows. Restricted views and RPC projections
provide staff only the fields needed for their coordination task. The public
queue board contains token/status/room information and no patient identity.
The service-role key is server-only.

## Auditable emergency coordination

Incidents have an append-oriented event history. Assignment, escalation,
acknowledgement, and resolution actions are timestamped so the system can
measure response duration from report to resolution. Escalation rules are
database-backed and a scheduled processor reassigns only overdue,
unacknowledged incidents. Notifications and incident state changes are written
as part of the same transaction where applicable.

## Campus time and honest estimates

Campus scheduling uses Asia/Kolkata for local dates and availability windows.
Queue estimates use measured completed-service history when available; the UI
does not invent a wait duration when the data is insufficient.

## Seed data and demonstration

Seed data uses realistic campus roles, locations, and schedules. The seed
script requires explicit local-only configuration and refuses hosted targets
by default. The demo credentials in the README are for the seeded demonstration
accounts, not production user credentials.

## Visual system

The interface uses a calm mint-green accent, warm neutral surfaces, and
Plus Jakarta Sans. Emergency screens use stronger contrast, large touch
targets, and plain-language actions; urgency colors are reserved for urgent
states.

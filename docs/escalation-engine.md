# Automated incident escalation

The auto-escalation engine reassigns only unacknowledged incidents in
`reported` or `escalated` status. The first timeout starts at `reported_at`;
each later timeout starts at the most recent `incident_events.created_at` for
an `escalated` event. A matching incident-type rule takes precedence over the
shared default rule for the same level. If neither exists, processing leaves
the incident unchanged.

Rules accept 30–900 second acknowledgement timeouts and the supported target
roles `responder` and `admin`. A responder target selects a different on-duty
responder by `priority_order`, shift start, and duty row ID. If no other
responder is on duty, the engine falls back to a different campus admin. An
admin target selects the earliest-created eligible administrator. If no
eligible target exists, that pass leaves the incident unchanged for a later
retry.

Every successful reassignment updates the incident, appends an `escalated`
event with `meta.from`, `meta.to`, and `meta.reason` (the assignee IDs and
timeout reason), retaining `previous_assignee_id` and `new_assignee_id` for
compatibility. It writes notifications for the new assignee, all other
administrators, and the previous assignee. These writes occur in the same
transaction. The processor takes the same transaction-scoped advisory lock
as incident reporting and responder duty changes, then locks each candidate
incident. This serializes assignment changes and keeps repeated or concurrent
passes idempotent.

## Scheduling and live deployment

The hosted CampusCare database was verified read-only on 2026-12-03. It has
`pg_cron` 1.6.4 installed and the following active jobs:

| Job | Schedule | Command |
| --- | --- | --- |
| `campuscare-process-escalations` | `30 seconds` | `select public.process_escalations();` |
| `campuscare-process-appointment-reminders` | `* * * * *` | `select public.process_appointment_reminders();` |

The hosted database also has the seeded shared default rules:

| Level | Acknowledgement timeout | Target role |
| --- | ---: | --- |
| 1 | 120 seconds | `responder` |
| 2 | 120 seconds | `admin` |

The initial auto-escalation migration registers the processor but does not
seed the rules; migration
`20261203195700_cleanup_test_table_and_seed_escalation_rules` installs the
shared defaults and removes the obsolete `public.test` table. The latest
hosted history contains all 32 repository migrations. The full database
snapshot is in the [database audit](./database-audit.md).

Administrators can review and change rule groups at `/admin/escalation-rules`.
Each configured group needs consecutive levels starting at 1, with timeouts
from 30 to 900 seconds and a target role of `responder` or `admin`. A
type-specific rule overrides the shared default at the same level; levels
without a type-specific rule continue to use the shared default. The
processor cannot reassign without a matching rule and an eligible recipient,
so keep active responder and admin rosters current.

To inspect the jobs in the connected database:

```sql
select jobid, schedule, command
from cron.job
where jobname in (
    'campuscare-process-escalations',
    'campuscare-process-appointment-reminders'
  )
  and database = current_database();
```

If an operator intentionally needs to remove a CampusCare job, unschedule
only the matching job rows; do not drop `pg_cron`, which may be used by other
jobs:

```sql
select cron.unschedule(jobid)
from cron.job
where jobname in (
    'campuscare-process-escalations',
    'campuscare-process-appointment-reminders'
  )
  and database = current_database();
```

`process_escalations()` is executable only by `service_role` through the API
and by the PostgreSQL scheduler's trusted database role. The internal
clock-parameter helper is not executable by client roles and is used only for
deterministic SQL tests. The production database audit made no schema or data
changes.

## Tests

Run the isolated tests only against a local Supabase-compatible database
after applying migrations:

```powershell
psql -X -v ON_ERROR_STOP=1 -f supabase\tests\escalation_engine_security.test.sql
```

The SQL test creates backdated fixtures inside a transaction and rolls them
back. It verifies timeout behavior, both escalation levels, acknowledgement,
repeat processing, lock acquisition, assignee/admin notifications, and
authorization. The transaction lock and row lock serialize simultaneous
processors; the SQL test checks lock acquisition and repeat behavior without
starting a second database session.

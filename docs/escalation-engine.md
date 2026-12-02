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
event with the previous and new assignee IDs and timeout reason, and writes
notifications for the new assignee, all other administrators, and the previous
assignee. These writes occur in the same transaction. The processor takes the
same transaction-scoped advisory lock as incident reporting and responder
duty changes, then locks each candidate incident. This serializes assignment
changes and keeps repeated or concurrent passes idempotent.

## Scheduling and deployment

The migration does not insert initial `escalation_rules`. The cron job can be
registered while the table is empty, but processing then finds no matching
rule and leaves every incident unchanged. Before relying on the scheduler:

1. Sign in as an administrator and open `/admin/escalation-rules`.
2. Save at least a level 1 rule in **Default — all incident types**. This
   supplies the first rule for every incident type that has no specific rule
   at that level. Each rule needs a 30–900 second acknowledgement timeout and
   a target of `responder` or `admin`.
3. Configure any later levels that should be used. Rule levels within each
   group must be consecutive, starting at 1. A type-specific rule overrides
   the default only at the same level; missing type-specific levels continue
   to use the default.
4. Ensure eligible recipients exist. A responder target needs a different
   on-duty responder; if none exists, the engine falls back to an admin
   different from the current assignee. An admin target needs an admin
   different from the current assignee. Without a matching rule or eligible
   recipient, a processing pass leaves the incident unchanged for a later
   retry.

The connected project was inspected read-only on 2026-12-02:

- The `pg_cron` extension is available (default version 1.6.4) but is not
  installed.
- The `cron` schema and `cron.job` table do not exist; there are no scheduled
  jobs.
- `escalation_rules` currently has no rows. Its existing schema, indexes, RLS,
  and admin/responder policies are preserved.

Supabase Cron uses `pg_cron`, and its supported interval syntax accepts
`30 seconds`. The migration installs the available extension and registers a
single named `campuscare-process-escalations` job after creating the
processor. Applying that migration will create the production schedule, so it
has deliberately not been applied in this task. No production data was
changed.

The schedule block does not add another job when at least one job with this
name already exists in the current database, but it does not remove duplicate
pre-existing rows or reconcile an existing job's schedule/command. Inspect the
named jobs before deployment or re-application:

```sql
select jobid, schedule, command
from cron.job
where jobname = 'campuscare-process-escalations'
  and database = current_database();
```

The migration has no automatic unschedule/rollback step. To remove this
schedule, unschedule every matching job explicitly; do not drop `pg_cron`,
which may be used by other jobs:

```sql
select cron.unschedule(jobid)
from cron.job
where jobname = 'campuscare-process-escalations'
  and database = current_database();
```

`process_escalations()` is executable only by `service_role` through the API
and by the PostgreSQL scheduler's trusted database role. The internal
clock-parameter helper is not executable by client roles and is used only for
deterministic SQL tests.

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

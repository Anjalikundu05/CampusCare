# Notifications and simulated SMS

CampusCare notifications are stored in `public.notifications`. Database event
triggers create appointment, OPD queue, and incident status notifications in
the same transaction as the event. Appointment notification keys and reminder
markers prevent duplicate records when requests or scheduled processors retry.
Existing incident-reporting and escalation functions remain the source of
assignment and escalation notifications.

The shared shell and `/notifications` page read notifications through the
authenticated Supabase client and explicitly scope queries to the signed-in
profile. RLS applies the same ownership restriction. Users can mark their own
notifications as read once; they cannot edit their content or clear the read
state.

## Appointment reminders

`process_appointment_reminders()` is a service-role-only processor. It uses a
transaction-scoped advisory lock, row locks with `SKIP LOCKED`, a
`reminder_sent_at` marker, and a unique notification key. The scheduled job
checks once a minute for booked appointments starting between 59 and 60 minutes
from its run time.

The migration registers `campuscare-process-appointment-reminders` only when
that named job is absent in the current database. The migration is not
deployed by this task; review its job registration before deployment and do
not apply it until deployment is approved.

## Simulated SMS

`lib/sms.js` is an isolated, server-only stub. It writes the message to
`public.sent_messages` and emits a server log labelled **Simulated SMS**. It
does not contact an SMS provider. The table has RLS enabled, and only
administrators can read its records through the application or Supabase API.

Configure `SUPABASE_SERVICE_ROLE_KEY` in `.env.local` for server-only
notification helper and simulated SMS writes. Never expose this key to browser
code or commit its value. The admin log page is `/admin/simulated-sms`.

## Tests

Run the JavaScript checks with:

```powershell
npm test
```

Run the SQL security and event test against a disposable local Supabase
database after applying migrations:

```powershell
psql -X -v ON_ERROR_STOP=1 -f supabase\tests\notifications_security.test.sql
```

The SQL reminder test checks the one-hour boundary, a retry, and the
transaction lock. A true two-connection race test requires running concurrent
database sessions against the local project; the SQL script itself does not
spawn those sessions.

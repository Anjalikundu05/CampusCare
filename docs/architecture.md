# CampusCare architecture

CampusCare is a JavaScript-only Next.js App Router application backed by
Supabase Auth and Postgres. It coordinates campus health-service access and
incident response; it is not a clinical record system.

## Application layers

- **Routes:** `app/` contains the public landing page, queue board, demo and
  authentication routes, plus patient, medical-officer, OPD-desk, responder,
  and administrator workflows.
- **UI:** reusable interface pieces live in `components/`; feature logic and
  server actions are colocated with the corresponding App Router feature.
- **Server-side domain logic:** `lib/` contains authentication, validation,
  scheduling, queue, incident, notification, and Supabase helpers.
- **Database:** `supabase/migrations/` is the ordered schema and policy
  history. Database functions and triggers enforce transactional operations
  such as slot reservation, queue updates, incident assignment, and escalation.
- **Deployment:** Vercel hosts the Next.js application. Supabase provides
  authentication, PostgreSQL, Realtime, and scheduled database jobs.

## Authentication and authorization

Supabase sessions use the shared server-side SSR client and cookies. The
application verifies the authenticated user through Supabase Auth and loads
the role from that user's `profiles` row; a role supplied by the browser is
not trusted. `proxy.js` handles session refresh and role-aware route redirects,
and protected pages/actions perform server-side authorization. Postgres RLS
remains the data-access boundary for authenticated requests. Privileged
service-role access is isolated in server-only code and must never be exposed
to the browser.

Public routes include `/`, `/queue-board`, `/demo`, and the authentication
flows. Role workflows are grouped under `/patient`, `/officer`, `/desk`,
`/responder`, and `/admin`. The `/queue-board` projection is intentionally
limited to public queue information; it does not expose patient identity.

## Data and background processing

The database contains profiles, departments, officer availability,
appointments, OPD queue entries, campus locations, responder duty, incidents,
incident events, escalation rules, notifications, audit logs, internal OPD
token counters, and sent-message audit records. Appointment data is limited to
a reason category and short non-clinical coordination note. Incident records
track report location, assignment, acknowledgement, status, and resolution
timing. Diagnoses, prescriptions, and treatment data are out of scope.

Supabase Realtime refreshes the applicable queue and notification views.
Postgres `pg_cron` runs `process_escalations()` every 30 seconds and
`process_appointment_reminders()` once per minute. The verified hosted
database state is summarized in the [database audit](./database-audit.md);
the escalation workflow is described in the
[escalation engine guide](./escalation-engine.md).

## Local development and verification

Copy `.env.example` to `.env.local`, configure a development Supabase project,
and run `npm install` followed by `npm run dev`. The seed script is guarded for
local-only use by default; its setup and non-production demo credentials are
in the [README](../README.md). Run `npm test`, `npm run lint`, and
`npm run build` for JavaScript tests, lint, and a production build. Database
security SQL tests in `supabase/tests/` require an isolated local
Supabase-compatible database and must not be run against production.

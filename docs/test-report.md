# CampusCare verification report

**Run date:** 2026-12-03

## Application checks

| Command | Result |
| --- | --- |
| `npm run lint` | Passed |
| `npm test` | Passed: 66 tests, 0 failures |
| `npm run build` | Passed: optimized Next.js production build completed |

The Node test suite covers authentication redirects, appointment and
availability rules, queue and incident validation, demo-account setup,
notifications, responder timing, admin validation, and local seed safeguards.
The production build generated the App Router routes successfully.

## Hosted database checks

The read-only Supabase catalog audit verified 32 applied migrations, all 15
public base tables with RLS enabled, 34 public policies, the two active
`pg_cron` jobs, and the two seeded default escalation rules. The obsolete
`public.test` table is absent. See the [database audit](./database-audit.md)
for the complete live snapshot.

## Production browser smoke check

The requested `vercel --prod` deployment created
`https://campuscare-qb0kym73f-parulrana1355-3354s-projects.vercel.app`, but
Vercel reports the deployment state as `BLOCKED` even though its build record
is `READY`. The public deployment page still says “Deployment is building.”
The new deployment has not been promoted to the stable production alias, so
the `/`, `/queue-board`, and `/demo` smoke checks and Patient/Admin demo logins
could not be verified against this release. Do not treat those checks as
passed until Vercel unblocks and promotes the deployment.

## Scope notes

The SQL security tests under `supabase/tests/` are intended for an isolated
local Supabase-compatible database and were not run against the hosted
production database. The live database check above was read-only.

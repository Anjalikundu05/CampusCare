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

**Run date:** 2026-12-03

**Production URL:** <https://campuscare-indol.vercel.app>

The latest Vercel Production deployment is `READY` and aliased to the URL
above. The required Production environment variable names were present in
`vercel env ls production`; secret values were not printed. `NEXT_PUBLIC_SITE_URL`
was verified as `https://campuscare-indol.vercel.app`.

| Route or flow | Result | Verification |
| --- | --- | --- |
| `/` | PASS | Landing page and live service strip loaded. Live data showed a 16-minute average OPD wait and one responder on duty. No application console errors or 500 responses were observed. |
| `/queue-board` | PASS | Loaded without login. The live `queue_board` Supabase request returned 200 and the page showed the empty-queue state. No application console errors or 500 responses were observed. |
| `/demo` | PASS | Demo role chooser loaded with no application console errors. |
| Patient | PASS | One-click login reached `/patient`; live summary showed 1 upcoming appointment, 3 term visits, and 4 unread notifications. |
| OPD Desk | PASS | One-click login reached `/desk`; live dashboard showed the queue and completed-appointment sections, including 5 completed visits. |
| Responder | PASS | One-click login reached `/responder`; 6 assigned active incidents and responder history were available. |
| Administrator | PASS | One-click login reached `/admin`; live analytics rendered 9 Recharts SVG surfaces, with live user, appointment, queue, and incident data. No application console or visible RPC errors were observed. |

Responsive landing-page screenshots were captured at 1440 × 900 and 390 × 844.
At 390px, the page had no horizontal overflow.

### Production follow-ups

- The landing page currently reports that verified campus emergency contacts
  are not configured. Do not treat emergency phone contact display as verified
  until the project data/configuration contains a confirmed campus number.
- `/queue-board` and authenticated dashboard routes display the browser title
  `CampusCare Design System`, although their page content loads correctly.
- Supabase Auth URL Configuration is not readable through the available
  project tools. Confirm/set these values in Supabase Dashboard → Authentication
  → URL Configuration:
  - **Site URL:** `https://campuscare-indol.vercel.app`
  - **Redirect URL:** `https://campuscare-indol.vercel.app/auth/callback`
  - **Redirect URL:** `https://campuscare-indol.vercel.app/**`

## Scope notes

The SQL security tests under `supabase/tests/` are intended for an isolated
local Supabase-compatible database and were not run against the hosted
production database. The live database check above was read-only.

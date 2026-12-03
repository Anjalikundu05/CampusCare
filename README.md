# CampusCare

CampusCare is a campus health-services scheduling and emergency-response
coordination platform. It supports service availability, appointment
coordination, OPD queue visibility, and responder coordination. It is not a
clinical system and must not store diagnoses, prescriptions, or treatment data.

## Run locally

```sh
npm install
cp .env.example .env.local
npm run dev
```

Before starting the app, replace the Supabase placeholders in `.env.local`
with the URL and publishable/anon key for your development project. Keep the
service-role key server-only. For the seeded demo, use a local Supabase stack
and its local service-role key as described below; never point the seed script
at a hosted or production project.

Open [http://localhost:3001](http://localhost:3001) to view the CampusCare
landing page. The design system is available at `/design-system`.

## Current foundation

- Next.js App Router with JavaScript and Tailwind CSS
- shadcn/ui components configured for JSX
- Plus Jakarta Sans, lucide-react icons, and CampusCare design tokens
- Supabase Auth sessions use the shared SSR clients, with registration,
  confirmation, sign-in, and password recovery routes
- Role redirects and protected route checks use the authenticated user's
  database-backed `profiles` role; self-registration cannot choose a role
- Supabase schema and RLS policies are maintained in `supabase/migrations/`
- Notifications and the simulated SMS log are documented in
  [notifications setup](./docs/notifications.md)
- See [authentication setup](./docs/authentication.md) and `.env.example` for
  local Supabase configuration
- See the [architecture](./docs/architecture.md),
  [design decisions](./docs/design-decisions.md),
  [RLS policies](./docs/rls-policies.md), and
  [hosted database audit](./docs/database-audit.md) for implementation and
  project-submission details

## Validation

```sh
npm test
npm run lint
npm run build
```

The current command results are recorded in the
[test report](./docs/test-report.md).

## Local demo seed

Start the local Supabase stack, then set `CAMPUSCARE_SEED_LOCAL_ONLY=true`,
`CAMPUSCARE_SEED_URL` to its loopback API URL, and
`CAMPUSCARE_SEED_SERVICE_ROLE_KEY` to its local service-role key. The seed
script refuses non-loopback URLs and never prints credentials. Do not run this
against hosted or production Supabase.

```sh
npm run seed
```

The local seed creates 40 patients, 8 medical officers, and 3 accounts for
each of the other roles. All seeded accounts for a role use that role's
password below; the listed three accounts per role are the intended demo
logins. The same role options are available for one-click sign-in at `/demo`.

| Role | Demo email | Password |
| --- | --- | --- |
| Patient | `patient01@campuscare.test` | `CampusCare-Patient-2026!` |
| Patient | `patient02@campuscare.test` | `CampusCare-Patient-2026!` |
| Patient | `patient03@campuscare.test` | `CampusCare-Patient-2026!` |
| Medical officer | `officer01@campuscare.test` | `CampusCare-Officer-2026!` |
| Medical officer | `officer02@campuscare.test` | `CampusCare-Officer-2026!` |
| Medical officer | `officer03@campuscare.test` | `CampusCare-Officer-2026!` |
| OPD desk | `desk01@campuscare.test` | `CampusCare-Desk-2026!` |
| OPD desk | `desk02@campuscare.test` | `CampusCare-Desk-2026!` |
| OPD desk | `desk03@campuscare.test` | `CampusCare-Desk-2026!` |
| Responder | `responder01@campuscare.test` | `CampusCare-Responder-2026!` |
| Responder | `responder02@campuscare.test` | `CampusCare-Responder-2026!` |
| Responder | `responder03@campuscare.test` | `CampusCare-Responder-2026!` |
| Admin | `admin01@campuscare.test` | `CampusCare-Admin-2026!` |
| Admin | `admin02@campuscare.test` | `CampusCare-Admin-2026!` |
| Admin | `admin03@campuscare.test` | `CampusCare-Admin-2026!` |

These are public local-demo credentials, not production credentials. Seed-only
patient and officer accounts beyond the three listed demo accounts use the
same password as the other accounts in their role.

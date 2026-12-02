# CampusCare

CampusCare is a campus health-services scheduling and emergency-response
coordination platform. It supports service availability, appointment
coordination, OPD queue visibility, and responder coordination. It is not a
clinical system and must not store diagnoses, prescriptions, or treatment data.

## Run locally

```sh
npm install
npm run dev
```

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

## Validation

```sh
npm run lint
npm run build
```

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

Open [http://localhost:3000](http://localhost:3000). The home route opens the
design-system page at `/design-system`.

## Current foundation

- Next.js App Router with JavaScript and Tailwind CSS
- shadcn/ui components configured for JSX
- Plus Jakarta Sans, lucide-react icons, and CampusCare design tokens
- Supabase, validation, date, and chart packages are installed for later tasks;
  no database schema or Supabase connection is created in this task

## Validation

```sh
npm run lint
npm run build
```

# CampusCare authentication

CampusCare uses the existing Supabase SSR clients for cookie-backed sessions.
Set the public project URL and anon/publishable key in `.env.local` using
`.env.example` as a template. Set `NEXT_PUBLIC_SITE_URL` to the application's
origin; local development uses `http://localhost:3001`.

In the Supabase Auth URL configuration, allow the callback URL
`<application-origin>/auth/callback`. Email confirmation and password recovery
links return through this route. Password recovery continues to
`/reset-password`; confirmed sign-ins are routed using the role read from the
authenticated user's `profiles` row.

For the current Vercel Production deployment, set `NEXT_PUBLIC_SITE_URL` to
`https://campuscare-indol.vercel.app`. In Supabase Dashboard → Authentication
→ URL Configuration, use:

- **Site URL:** `https://campuscare-indol.vercel.app`
- **Redirect URLs:** `https://campuscare-indol.vercel.app/auth/callback`
- **Redirect URLs:** `https://campuscare-indol.vercel.app/**`

Keep the local development origin (`http://localhost:3001/auth/callback`) in
the allowlist when local email-confirmation and password-recovery testing is
needed. Use the exact current Vercel production alias if the deployment domain
changes.

Self-registration accepts only campus profile details already supported by the
database trigger. It does not accept a role: new profiles are assigned
`patient` by the database. Staff roles must be assigned through trusted
administrative processes. Do not add a service-role key to this application or
collect clinical information in authentication forms.

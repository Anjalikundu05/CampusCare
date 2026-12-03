# Appointment scheduling

Patient booking is available at `/patient/appointments`; `/patient/book-appointment`
redirects to its Book new tab. Booking and rescheduling reserve slots through
database functions that lock the slot row inside the transaction. Cancellation
uses a database function as well, so the slot release and appointment status
change commit together.

The patient change cutoff defaults to two hours. The server-side checks use
`APPOINTMENT_CHANGE_CUTOFF_HOURS`; set it to an integer from 1 to 24 in
`.env.local` and `.env.example` when the product owner configures another value.
The Supabase database must use the matching setting
`campuscare.appointment_change_cutoff_hours` for its authoritative checks.
Configure that Postgres setting for the Supabase database connection (for
example, with a database/role setting managed by the deployment owner). If it is
unset or invalid, database functions enforce the two-hour default. Never change
hosted or production settings as part of local development.

Medical officers can manage their own weekly schedule at `/officer/schedule`.
Generated slots use the Asia/Kolkata campus timezone and are created in a
four-week window. Blocking a day removes only unbooked slots; existing
appointments remain unchanged.

The Supabase SQL tests, including row-locking and cutoff enforcement, require a
local database. They are deferred when Docker is unavailable; JavaScript unit
tests do not substitute for those database checks.

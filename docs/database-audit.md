# CampusCare hosted database audit

**Verified:** 2026-12-03
**Mode:** Read-only catalog and migration-history inspection
**Project:** `CampusCare` (`mqxwhlhesrqacrajiqws`)
**Region:** `ap-southeast-2`
**PostgreSQL:** 17.12
**Project status:** `ACTIVE_HEALTHY`

## Result

The hosted database is synchronized with the repository migration history:
**32 migrations are applied**, including the cleanup and seeded escalation
rules migration `20261203195700_cleanup_test_table_and_seed_escalation_rules`.
The audit found no extra public base tables, no public base tables with RLS
disabled, and no pending repository migrations.

| Check | Live result |
| --- | --- |
| Applied migrations | 32 |
| Public base tables | 15 |
| Public base tables with RLS enabled | 15 |
| Public tables with RLS disabled | 0 |
| Public RLS policies | 34 |
| Extra `public.test` table | Removed |
| `pg_cron` | Installed, version 1.6.4 |
| Active CampusCare cron jobs | 2 |

`opd_token_counters` intentionally has RLS enabled with no client-facing
policies or table grants. Its access is mediated by the trusted token function.
This is the only public table without a policy; it is not an RLS-disabled
table.

## Applied migration inventory

The hosted migration history reports these 32 applied migrations, in order:

1. `20261129214342_campuscare_enums`
2. `20261129214355_campuscare_schema`
3. `20261129214416_campuscare_functions_triggers`
4. `20261129214424_campuscare_seed_realtime`
5. `20261129215903_campuscare_atomic_opd_tokens`
6. `20261129221708_campuscare_prompt2_corrections`
7. `20261130000700_campuscare_rls_policies`
8. `20261202042729_registration_profile_metadata`
9. `20261202042921_secure_appointment_booking`
10. `20261202043100_secure_patient_queue_rpc`
11. `20261202044929_secure_patient_incident_reporting`
12. `20261202045254_responder_console`
13. `20261202045617_patient_dashboard_queue`
14. `20261202053110_campuscare_auto_escalation`
15. `20261202085600_campuscare_notification_types`
16. `20261202085709_campuscare_notifications`
17. `20261202182000_role_dashboard_operations`
18. `20261203030720_validate_patient_booking_inserts`
19. `20261203030800_index_sent_messages_recipient`
20. `20261203031800_require_responder_resolution_category`
21. `20261203033000_prompt7_booking_cutoff_and_categories`
22. `20261203040000_prompt8_queue_operations`
23. `20261203040500_patient_false_alarm_cancellation`
24. `20261203050000_prompt10_responder_acknowledgement_timer`
25. `20261203050100_prompt11_escalation_event_metadata`
26. `20261203060000_prompt13_admin_console`
27. `20261203071800_admin_demo_incident_simulation`
28. `20261203075000_prompt14_emergency_rate_limit`
29. `20261203090622_prompt14_responder_timeout_lookup`
30. `20261203183724_profile_directory_access_scope`
31. `20261203190000_staff_table_history_scope`
32. `20261203195700_cleanup_test_table_and_seed_escalation_rules`

## Scheduled jobs

Both expected `pg_cron` jobs are active in the hosted database:

| Job | Schedule | Command | Status |
| --- | --- | --- | --- |
| `campuscare-process-escalations` | `30 seconds` | `select public.process_escalations();` | Active |
| `campuscare-process-appointment-reminders` | `* * * * *` | `select public.process_appointment_reminders();` | Active |

## Seeded escalation configuration

The shared default escalation group (`incident_type IS NULL`) has two rules:

| Level | Acknowledgement timeout | Target role |
| --- | ---: | --- |
| 1 | 120 seconds | `responder` |
| 2 | 120 seconds | `admin` |

Incident-type-specific rules may override the shared defaults at the same
level. The escalation processor and its scheduling behavior are described in
the [escalation engine guide](./escalation-engine.md).

## RLS verification

All 15 public base tables have row-level security enabled. The hosted catalog
reports 34 public policies. The `public.test` table identified in the earlier
audit is absent. Client access remains scoped by the role and ownership
policies documented in [RLS policies](./rls-policies.md); internal counters are
available only through trusted database functions.

This was a catalog and migration-history check only. No hosted schema or data
was changed during the audit.
